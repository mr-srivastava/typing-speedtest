import type { CumulativeStats, TestSession } from './types';

/** The totals with `test` added. Neither argument is changed. */
export function addToTotals(
  totals: CumulativeStats | undefined,
  test: TestSession,
): CumulativeStats {
  const { counters } = test;
  return {
    totalTests: (totals?.totalTests ?? 0) + 1,
    firstTestDate: totals?.firstTestDate || test.testDate,
    totalTimeSpent: (totals?.totalTimeSpent ?? 0) + test.testDuration,
    totalCorrectChars: (totals?.totalCorrectChars ?? 0) + counters.correctChars,
    totalTypedChars: (totals?.totalTypedChars ?? 0) + counters.typedChars,
    totalBackspaces: (totals?.totalBackspaces ?? 0) + counters.backspaces,
    totalCorrectWords: (totals?.totalCorrectWords ?? 0) + counters.correctWords,
    totalCompletedWords: (totals?.totalCompletedWords ?? 0) + counters.completedWords,
  };
}
