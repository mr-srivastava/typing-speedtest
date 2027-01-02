import type { TestSession } from '@/modules/session/types';
import type { TypingTestFinishedSnapshot } from '@/modules/typing-test';
import { capChartPoints } from '@/modules/session/cap-chart-points';

export function buildTestSession(snapshot: TypingTestFinishedSnapshot): TestSession {
  return capChartPoints({
    ...snapshot.result,
    testDate: new Date().toISOString(),
    config: { ...snapshot.config },
    counters: {
      correctChars: snapshot.correctChars,
      typedChars: snapshot.typedChars,
      backspaces: snapshot.insights.correctionCount,
      correctWords: snapshot.correctWordCount,
      completedWords: snapshot.totalWordCount,
    },
    insights: snapshot.insights,
  });
}
