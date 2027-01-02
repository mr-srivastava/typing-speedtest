import { describe, expect, it } from 'vitest';
import { deriveLiveTypingAnalytics } from './analytics';
import { DEFAULT_TEST_CONFIG } from './config';
import type { TypingTestState } from './create-typing-test';
import { buildTypingTestResult, type TypingTestResultInput } from './result';
import { deriveInsights } from './measure';
import type { TypingTestFinishedSnapshot } from './typing-test-machine';

function timeState(): Extract<TypingTestState, { mode: 'time' }> {
  return {
    phase: 'active',
    config: DEFAULT_TEST_CONFIG,
    mode: 'time',
    elapsedSeconds: 30,
    timerRemaining: 30,
    timerDuration: 60,
    referenceText: 'hello world',
    input: 'hello',
    cursor: 5,
    passageDone: false,
    loadingMore: false,
    correctWordCount: 1,
    totalWordCount: 1,
    correctChars: 5,
    typedChars: 5,
    eventLog: [...'hello'].map((char) => ({
      type: 'char',
      t: 0,
      char,
      expected: char,
      correct: true,
    })),
    testStartTime: 0,
    snapshot: null,
    loadError: null,
  };
}

describe('deriveLiveTypingAnalytics', () => {
  it('owns the time-mode WPM and accuracy calculations', () => {
    const analytics = deriveLiveTypingAnalytics(timeState());

    expect(analytics.wpm).toBe(2);
    expect(analytics.accuracy).toBe(100);
    expect(analytics).toMatchObject({ mode: 'time', timerRemaining: 30, timerDuration: 60 });
  });

  it('counts a typo that was fixed', () => {
    const key = (correct: boolean) =>
      ({ type: 'char', t: 0, char: 'h', expected: 'h', correct }) as const;
    const analytics = deriveLiveTypingAnalytics({
      ...timeState(),
      eventLog: [key(false), { type: 'backspace', t: 0, wasCorrect: false }, key(true)],
    });

    expect(analytics.accuracy).toBe(50);
  });

  it('uses word-mode elapsed time and exposes final event-sourced analytics', () => {
    const analytics = deriveLiveTypingAnalytics({
      ...timeState(),
      mode: 'words',
      elapsedSeconds: 10,
      snapshot: (() => {
        const snapshot: TypingTestResultInput &
          Pick<TypingTestFinishedSnapshot, 'insights' | 'config'> = {
          config: DEFAULT_TEST_CONFIG,
          mode: 'words',
          elapsedSeconds: 10,
          correctWordCount: 1,
          totalWordCount: 1,
          correctChars: 5,
          typedChars: 5,
          insights: deriveInsights([], []),
          wpmSeries: [{ second: 1, wpm: 60, rawWpm: 60 }],
          consistency: 92,
        };
        return { ...snapshot, result: buildTypingTestResult(snapshot) };
      })(),
    });

    expect(analytics.wpm).toBe(6);
    expect(analytics.consistency).toBe(92);
    expect(analytics.wpmSeries).toEqual([{ second: 1, wpm: 60, rawWpm: 60 }]);
  });
});
