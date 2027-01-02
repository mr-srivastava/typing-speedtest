import { describe, expect, it } from 'vitest';
import { buildTestSession } from './build-test-session';
import {
  buildTypingTestResult,
  DEFAULT_TEST_CONFIG,
  type TestTiming,
  type TypingEventLog,
  type TypingTestFinishedSnapshot,
  type TypingTestResultInput,
} from '@/modules/typing-test';
import { deriveInsights } from '@/modules/typing-test/measure';

type AccuracyOverrides = Partial<
  Omit<
    TypingTestFinishedSnapshot,
    'mode' | 'timerRemaining' | 'timerDuration' | 'elapsedSeconds' | 'result' | 'insights'
  >
> & { eventLog?: TypingEventLog };

function makeSnapshot(
  timing: TestTiming,
  overrides: AccuracyOverrides = {},
): TypingTestFinishedSnapshot {
  const { eventLog = [], ...counts } = overrides;
  const wpmSeries = counts.wpmSeries ?? [{ second: 1, wpm: 60, rawWpm: 60 }];
  const snapshot: TypingTestResultInput & Pick<TypingTestFinishedSnapshot, 'insights'> = {
    correctWordCount: 10,
    totalWordCount: 10,
    correctChars: 50,
    typedChars: 50,
    consistency: 90,
    ...timing,
    ...counts,
    wpmSeries,
    insights: deriveInsights(eventLog, wpmSeries),
  };
  return { ...snapshot, result: buildTypingTestResult(snapshot) };
}

describe('buildTestSession', () => {
  it('uses the elapsed time for time-mode duration', () => {
    // finished with 10s left on a 60s test
    const snapshot = makeSnapshot({
      mode: 'time',
      elapsedSeconds: 50,
      timerRemaining: 10,
      timerDuration: 60,
    });
    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);
    expect(session.testDuration).toBe(50); // finished early
  });

  it('uses elapsedSeconds for word-mode duration', () => {
    const snapshot = makeSnapshot({ mode: 'words', elapsedSeconds: 42 });
    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);
    expect(session.testDuration).toBe(42);
  });

  it('passes through consistency and wpmSeries', () => {
    const snapshot = makeSnapshot({
      mode: 'time',
      elapsedSeconds: 60,
      timerRemaining: 0,
      timerDuration: 60,
    });
    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);
    expect(session.consistency).toBe(90);
    expect(session.wpmSeries).toEqual([{ second: 1, wpm: 60, rawWpm: 60 }]);
  });

  it('computes wpm/rawWpm from correct/typed chars over the resolved duration', () => {
    // 50 chars / 5 / (50s / 60) = 12 wpm
    const snapshot = makeSnapshot(
      { mode: 'time', elapsedSeconds: 50, timerRemaining: 10, timerDuration: 60 },
      { correctChars: 50, typedChars: 60 },
    );
    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);
    expect(session.wpm).toBe(12);
    expect(session.rawWpm).toBe(14); // 60/5/(50/60) = 14.4 -> 14
  });

  it('persists canonical counters, configuration, and compact event insights', () => {
    const snapshot = makeSnapshot(
      { mode: 'time', elapsedSeconds: 60, timerRemaining: 0, timerDuration: 60 },
      {
        eventLog: [
          { type: 'char', t: 0, char: 'x', expected: 'a', correct: false },
          { type: 'backspace', t: 1, wasCorrect: false },
        ],
      },
    );
    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);
    expect(session.config).toEqual(DEFAULT_TEST_CONFIG);
    expect(session.counters).toMatchObject({ correctChars: 50, typedChars: 50, backspaces: 1 });
    expect(session.insights).toMatchObject({
      correctionCount: 1,
      errorPairs: [{ expected: 'a', typed: 'x', count: 1 }],
      keys: { a: { attempts: 1, correct: 0 } },
    });
  });

  it('saves at most 600 chart points for a very long test', () => {
    const wpmSeries = Array.from({ length: 28_800 }, (_, index) => ({
      second: index + 1,
      wpm: index < 14_400 ? 40 : 60,
      rawWpm: 60,
    }));
    const eventLog = Array.from({ length: 100 }, (_, index) => ({
      type: 'char' as const,
      t: index * 288_000,
      char: 'a',
      expected: 'a',
      correct: true as const,
    }));
    const snapshot = makeSnapshot(
      { mode: 'words', elapsedSeconds: 28_800 },
      { wpmSeries, eventLog },
    );

    const session = buildTestSession(snapshot, DEFAULT_TEST_CONFIG);

    expect(session.wpmSeries).toHaveLength(600);
    expect(session.wpmSeries[0]).toEqual({ second: 48, wpm: 40, rawWpm: 60 });
    expect(session.wpmSeries.at(-1)).toEqual({ second: 28_800, wpm: 60, rawWpm: 60 });
    expect(session.insights.pace).toHaveLength(600);
    expect(session.insights.pace.at(-1)?.second).toBe(28_800);
    expect(session.insights.pace.reduce((sum, point) => sum + point.typedChars, 0)).toBe(100);
    expect(session.insights.pauses).toEqual({ earlyAverageWpm: 60, finalAverageWpm: 60 });
  });
});
