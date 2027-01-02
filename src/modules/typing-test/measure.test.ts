import { describe, expect, it } from 'vitest';
import { deriveConsistency, deriveInsights, deriveWpmSeries } from './measure';
import { diffInputToEvents, type TypingEventLog, type TypingLogEvent } from './event-log';

function charAt(t: number, correct = true): TypingLogEvent {
  return { type: 'char', t, char: 'a', expected: correct ? 'a' : 'b', correct };
}

function backspaceAt(t: number, wasCorrect = true): TypingLogEvent {
  return { type: 'backspace', t, wasCorrect };
}

describe('deriveWpmSeries', () => {
  it('returns an empty series for an empty log', () => {
    expect(deriveWpmSeries([])).toEqual([]);
  });

  it('buckets chars typed within the same second into one point', () => {
    const log: TypingEventLog = [charAt(100), charAt(300), charAt(500), charAt(700), charAt(900)];
    const series = deriveWpmSeries(log);
    expect(series).toHaveLength(1);
    // 5 correct chars / 5 = 1 "word", over 1 second -> 60 wpm
    expect(series[0]).toEqual({ second: 1, wpm: 60, rawWpm: 60 });
  });

  it('nets a backspace against the char it removes', () => {
    const log: TypingEventLog = [
      charAt(100),
      charAt(200, false),
      backspaceAt(300, false),
      charAt(400),
    ];
    const series = deriveWpmSeries(log);
    expect(series[0].rawWpm).toBeGreaterThan(0);
    // both chars left standing are correct, so correct wpm should equal raw wpm
    expect(series[0].wpm).toBe(series[0].rawWpm);
  });

  it('produces one point per elapsed second, including idle seconds', () => {
    const log: TypingEventLog = [charAt(100), charAt(2500)];
    const series = deriveWpmSeries(log);
    expect(series.map((point) => point.second)).toEqual([1, 2, 3]);
  });
});

describe('deriveConsistency', () => {
  it('returns 0 for an empty series', () => {
    expect(deriveConsistency([])).toBe(0);
  });

  it('returns 100 for a perfectly even series', () => {
    const series = [
      { second: 1, wpm: 60, rawWpm: 60 },
      { second: 2, wpm: 60, rawWpm: 60 },
      { second: 3, wpm: 60, rawWpm: 60 },
    ];
    expect(deriveConsistency(series)).toBe(100);
  });

  it('drops below 100 for an uneven series', () => {
    const series = [
      { second: 1, wpm: 120, rawWpm: 120 },
      { second: 2, wpm: 0, rawWpm: 0 },
      { second: 3, wpm: 120, rawWpm: 120 },
    ];
    expect(deriveConsistency(series)).toBeLessThan(100);
  });
});

describe('deriveWpmSeries at the end of a test', () => {
  const steady = Array.from({ length: 30 }, (_, index) => charAt(index * 100 + 50));

  it('folds keystrokes after a timed test ran out into its last second', () => {
    const series = deriveWpmSeries([...steady, charAt(3010)], 3);
    expect(series.map((point) => point.second)).toEqual([1, 2, 3]);
    expect(series[2].rawWpm).toBe(132);
  });

  it('keeps idle seconds at the end of a timed test', () => {
    const series = deriveWpmSeries([charAt(100)], 3);
    expect(series.map((point) => point.rawWpm)).toEqual([12, 0, 0]);
  });

  it('does not score a short final fragment as a full second', () => {
    const series = deriveWpmSeries([...steady, charAt(3200)]);
    expect(series).toHaveLength(3);
    // 11 chars over 1.2 seconds
    expect(series[2].rawWpm).toBe(110);
  });

  it('rates a longer final fragment over its own duration', () => {
    const series = deriveWpmSeries([...steady, charAt(3100), charAt(3600)]);
    expect(series).toHaveLength(4);
    // 2 chars over 0.6 seconds
    expect(series[3].rawWpm).toBe(40);
  });
});

describe('deriveInsights', () => {
  it('creates privacy-safe pace, key, pair, and pause telemetry', () => {
    const insights = deriveInsights(
      [
        { type: 'char', t: 100, char: 'a', expected: 'a', correct: true },
        { type: 'char', t: 800, char: 't', expected: 'r', correct: false },
        { type: 'backspace', t: 900, wasCorrect: false },
        { type: 'char', t: 1700, char: 'r', expected: 'r', correct: true },
      ],
      [
        { second: 1, wpm: 12, rawWpm: 24 },
        { second: 2, wpm: 12, rawWpm: 12 },
      ],
    );

    expect(insights.pace).toEqual([
      { second: 1, typedChars: 2, correctChars: 1 },
      { second: 2, typedChars: 1, correctChars: 1 },
    ]);
    expect(insights.keys?.r).toEqual({
      attempts: 2,
      correct: 1,
      errorPairs: [{ expected: 'r', typed: 't', count: 1 }],
    });
    expect(insights.pauses).toEqual({ earlyAverageWpm: 24, finalAverageWpm: 0 });
  });

  it('keeps a key pair even when it is outside the global top twelve', () => {
    const eventLog = Array.from({ length: 13 }, (_, index) => ({
      type: 'char' as const,
      t: index,
      char: 'x',
      expected: String.fromCharCode(97 + index),
      correct: false as const,
    }));
    const insights = deriveInsights(eventLog, [{ second: 1, wpm: 0, rawWpm: 0 }]);
    expect(insights.errorPairs).toHaveLength(12);
    expect(insights.keys?.m?.errorPairs).toEqual([{ expected: 'm', typed: 'x', count: 1 }]);
  });
});

describe('deriveInsights at the end of a test', () => {
  it('counts keystrokes after the last second in the last second', () => {
    const insights = deriveInsights(
      [{ type: 'char', t: 1010, char: 'a', expected: 'a', correct: true }],
      [{ second: 1, wpm: 12, rawWpm: 12 }],
    );
    expect(insights.pace[0].typedChars).toBe(1);
  });
});

describe('deriveInsights on mistakes and corrections', () => {
  const miss = (expected: string, typed: string, t: number) =>
    ({ type: 'char', t, char: typed, expected, correct: false }) as const;

  it('adds up the same wrong key for a capital and a small letter', () => {
    const insights = deriveInsights(
      [miss('T', 'x', 1), miss('T', 'x', 2), miss('t', 'x', 3), miss('t', 'T', 4)],
      [{ second: 1, wpm: 0, rawWpm: 0 }],
    );

    expect(insights.keys.t.errorPairs).toEqual([
      { expected: 't', typed: 'x', count: 3 },
      { expected: 't', typed: 'T', count: 1 },
    ]);
  });

  it('counts deleting a word as one correction, and two presses as two', () => {
    const log = [
      ...diffInputToEvents('hello', '', 'hello', 1),
      ...diffInputToEvents('he', 'h', 'hello', 2),
      ...diffInputToEvents('h', '', 'hello', 2),
    ];

    expect(deriveInsights(log, [{ second: 1, wpm: 0, rawWpm: 0 }]).correctionCount).toBe(3);
  });
});
