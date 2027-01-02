import { describe, expect, it } from 'vitest';
import { deriveCoachingInsight, weakestKey } from './coaching';
import {
  accuracyBySecond,
  assessTest,
  averagesOf,
  characterAccuracy,
  commonMistakes,
  comparableTests,
  mistakeLabel,
  scoreAccuracy,
  scoreWpm,
} from './scores';
import type { TestSession } from '@/modules/session/types';

const config = {
  mode: 'time' as const,
  timeSeconds: 60,
  wordCount: 25,
  language: 'english' as const,
  punctuationEnabled: false,
  numbersEnabled: false,
};

const emptyInsights = {
  correctionCount: 0,
  errorPairs: [],
  pace: [],
  keys: {},
  pauses: { earlyAverageWpm: 0, finalAverageWpm: 0 },
};

function test(wpm: number, date: string, overrides: Partial<TestSession> = {}): TestSession {
  const rawWpm = overrides.rawWpm ?? wpm + 5;
  return {
    wpm,
    rawWpm,
    testDate: date,
    testDuration: 60,
    consistency: 80,
    wpmSeries: [],
    config,
    counters: {
      correctChars: wpm * 5,
      typedChars: rawWpm * 5,
      backspaces: 0,
      correctWords: 19,
      completedWords: 20,
    },
    insights: emptyInsights,
    ...overrides,
  };
}

describe('coaching', () => {
  it('makes a weak-key recommendation only with enough presses', () => {
    // The user typed W where R was expected: R is the weak key, not W.
    const current = test(70, '2026-01-03T00:00:00.000Z', {
      rawWpm: 70,
      insights: { ...emptyInsights, keys: { r: { attempts: 10, correct: 7, errorPairs: [] } } },
    });
    expect(deriveCoachingInsight(current).title).toBe('Focus on R');
  });

  it('ignores the inactive target when comparing matching configurations', () => {
    const current = test(70, '2026-01-03T00:00:00.000Z');
    const differentWordTarget = test(60, '2026-01-01T00:00:00.000Z', {
      config: { ...config, wordCount: 100 },
    });
    const otherDuration = test(90, '2026-01-02T12:00:00.000Z', {
      config: { ...config, timeSeconds: 15 },
    });
    const matching = test(64, '2026-01-02T00:00:00.000Z');
    expect(
      comparableTests(current, [current, differentWordTarget, otherDuration, matching]),
    ).toEqual([differentWordTarget, matching]);
  });
});

describe('scores', () => {
  const earlier = [60, 62, 64].map((wpm) => test(wpm, `2026-01-0${wpm - 58}T00:00:00.000Z`));

  it('needs three earlier tests before judging a number', () => {
    expect(averagesOf(earlier.slice(0, 2))).toBeUndefined();
    expect(averagesOf(earlier)?.wpm).toBe(62);
    expect(scoreWpm(10, undefined)).toBe('neutral');
  });

  it('allows 10% below average speed and 3 points below average accuracy', () => {
    expect([scoreWpm(70, 70), scoreWpm(63, 70), scoreWpm(62, 70)]).toEqual(['good', 'fair', 'low']);
    expect([scoreAccuracy(94, 94), scoreAccuracy(91, 94), scoreAccuracy(90, 94)]).toEqual([
      'good',
      'fair',
      'low',
    ]);
  });

  it('builds running accuracy and ranks common mistakes', () => {
    const pace = [
      { second: 1, typedChars: 4, correctChars: 4 },
      { second: 2, typedChars: 4, correctChars: 2 },
    ];
    const current = test(70, '2026-01-03T00:00:00.000Z', {
      insights: { ...emptyInsights, pace, errorPairs: [{ expected: 'r', typed: 'e', count: 2 }] },
    });
    expect(accuracyBySecond(current).map((point) => point.accuracy)).toEqual([100, 75]);
    expect(commonMistakes([current, current])).toEqual([{ label: 'E instead of R', count: 4 }]);
    expect(mistakeLabel('t', 'T')).toBe('t instead of T');
  });
});

describe('one meaning for each number', () => {
  it('counts a fixed typo against accuracy, and ends the chart on the same figure', () => {
    // 25 characters left in the text, all correct, after one typo that was fixed.
    const current = test(5, '2026-01-03T00:00:00.000Z', {
      rawWpm: 5,
      insights: { ...emptyInsights, pace: [{ second: 1, typedChars: 26, correctChars: 25 }] },
    });
    expect(characterAccuracy(current)).toBe(96);
    expect(accuracyBySecond(current).at(-1)?.accuracy).toBe(96);
  });

  it('scores a test against tests with the same settings only', () => {
    const current = test(70, '2026-01-09T00:00:00.000Z');
    const same = [60, 62, 64].map((wpm) => test(wpm, `2026-01-0${wpm - 58}T00:00:00.000Z`));
    const other = test(200, '2026-01-07T00:00:00.000Z', {
      config: { ...config, timeSeconds: 15 },
    });
    expect(assessTest(current, [current, other, ...same])).toMatchObject({
      average: { wpm: 62 },
      wpmScore: 'good',
    });
  });

  it('names the same weak key in the tip as on the keyboard', () => {
    const keys = {
      q: { attempts: 5, correct: 3, errorPairs: [] },
      r: { attempts: 10, correct: 8, errorPairs: [] },
    };
    const current = test(70, '2026-01-03T00:00:00.000Z', {
      rawWpm: 70,
      insights: { ...emptyInsights, keys },
    });
    expect(weakestKey(keys)).toBe('q');
    expect(deriveCoachingInsight(current).title).toBe('Focus on Q');
  });

  it('says nothing about pace when there are too few seconds to compare', () => {
    const pace = [1, 2, 3, 4].map((second) => ({ second, typedChars: 5, correctChars: 5 }));
    const current = test(70, '2026-01-03T00:00:00.000Z', {
      rawWpm: 70,
      insights: { ...emptyInsights, pace, pauses: { earlyAverageWpm: 66, finalAverageWpm: 0 } },
    });
    expect(deriveCoachingInsight(current).title).not.toBe('Finish with the same rhythm');
  });
});
