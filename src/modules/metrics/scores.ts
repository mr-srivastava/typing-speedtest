import type { TestSession } from '@/modules/session/types';
import { calculateCharacterAccuracy } from '@/modules/typing-test';
import { matchesConfig } from './coaching';

/** How a number compares with the user's own average. Neutral until there is enough history. */
export type Score = 'good' | 'fair' | 'low' | 'neutral';

export const MIN_BASELINE_TESTS = 3;

export interface Averages {
  wpm: number;
  accuracy: number;
}

/** Correct keystrokes out of all keystrokes, so a typo counts even when it was fixed. */
export function characterAccuracy(test: TestSession): number {
  // A record without per-second counts only knows the final text.
  return (
    accuracyBySecond(test).at(-1)?.accuracy ??
    calculateCharacterAccuracy(test.counters.correctChars, test.counters.typedChars)
  );
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function averagesOf(tests: TestSession[]): Averages | undefined {
  if (tests.length < MIN_BASELINE_TESTS) return undefined;
  return {
    wpm: Math.round(mean(tests.map((test) => test.wpm))),
    accuracy: Math.round(mean(tests.map(characterAccuracy))),
  };
}

/** Tests taken with the same settings as `current`, not counting `current` itself. */
export function comparableTests(current: TestSession, recent: TestSession[]): TestSession[] {
  return recent.filter(
    (test) => test.testDate !== current.testDate && matchesConfig(test, current),
  );
}

/** Fair is up to 10% below average. */
export function scoreWpm(wpm: number, average: number | undefined): Score {
  if (average === undefined) return 'neutral';
  if (wpm >= average) return 'good';
  return wpm >= average * 0.9 ? 'fair' : 'low';
}

/** Fair is up to 3 points below average. Keys are scored the same way. */
export function scoreAccuracy(accuracy: number, average: number | undefined): Score {
  if (average === undefined) return 'neutral';
  if (accuracy >= average) return 'good';
  return accuracy >= average - 3 ? 'fair' : 'low';
}

/** A test's WPM and accuracy judged against the other tests in `tests` with the same settings. */
export function assessTest(test: TestSession, tests: TestSession[]) {
  const average = averagesOf(comparableTests(test, tests));
  const accuracy = characterAccuracy(test);
  return {
    average,
    accuracy,
    wpmScore: scoreWpm(test.wpm, average?.wpm),
    accuracyScore: scoreAccuracy(accuracy, average?.accuracy),
  };
}

/** Totals for the small figures under the cards, over one test or many. */
export function summarizeTests(tests: TestSession[]) {
  const correctWords = tests.reduce((sum, test) => sum + test.counters.correctWords, 0);
  const completedWords = tests.reduce((sum, test) => sum + test.counters.completedWords, 0);
  const average = (values: number[]) => (values.length ? Math.round(mean(values)) : 0);
  return {
    rawWpm: average(tests.map((test) => test.rawWpm)),
    wordAccuracy: completedWords ? Math.round((correctWords / completedWords) * 100) : 0,
    mistakeCost: average(tests.map((test) => Math.max(0, test.rawWpm - test.wpm))),
    consistency: average(tests.map((test) => test.consistency)),
  };
}

/** Character accuracy from the start of the test up to each second. */
export function accuracyBySecond(test: TestSession): { second: number; accuracy: number }[] {
  let typed = 0;
  let correct = 0;
  if (!test.insights.pace.some((bucket) => bucket.typedChars > 0)) return [];
  return test.insights.pace.map((bucket) => {
    typed += bucket.typedChars;
    correct += bucket.correctChars;
    return { second: bucket.second, accuracy: calculateCharacterAccuracy(correct, typed) };
  });
}

/** Keeps the case when that is the whole mistake, so it never reads "T instead of T". */
export function mistakeLabel(typed: string, expected: string): string {
  return typed.toLowerCase() === expected.toLowerCase()
    ? `${typed} instead of ${expected}`
    : `${typed.toUpperCase()} instead of ${expected.toUpperCase()}`;
}

/** The three wrong keys pressed most often across `tests`. */
export function commonMistakes(tests: TestSession[]): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const test of tests) {
    for (const pair of test.insights.errorPairs) {
      const label = mistakeLabel(pair.typed, pair.expected);
      counts.set(label, (counts.get(label) ?? 0) + pair.count);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, count]) => ({ label, count }));
}
