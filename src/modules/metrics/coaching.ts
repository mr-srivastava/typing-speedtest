import type { TestSession } from '@/modules/session/types';

export interface CoachingInsight {
  title: string;
  detail: string;
}

export function matchesConfig(a: TestSession, b: TestSession): boolean {
  if (a.config.mode !== b.config.mode) return false;
  if (a.config.mode === 'time' && a.config.timeSeconds !== b.config.timeSeconds) return false;
  if (a.config.mode === 'words' && a.config.wordCount !== b.config.wordCount) return false;
  return (
    a.config.language === b.config.language &&
    a.config.punctuationEnabled === b.config.punctuationEnabled &&
    a.config.numbersEnabled === b.config.numbersEnabled
  );
}

export function deriveCoachingInsight(test: TestSession): CoachingInsight {
  const mistakeCost = Math.max(0, test.rawWpm - test.wpm);
  if (mistakeCost >= 5) {
    return {
      title: 'Cut uncorrected mistakes',
      detail: `Mistakes left in the text cost ${mistakeCost} WPM. Try slowing down to catch them.`,
    };
  }

  const pace = test.insights.pauses;
  if (pace.finalAverageWpm + 8 < pace.earlyAverageWpm) {
    return {
      title: 'Finish with the same rhythm',
      detail: `Your pace fell from ${pace.earlyAverageWpm} to ${pace.finalAverageWpm} raw WPM near the end. Try to keep one pace.`,
    };
  }

  const weakKey = Object.entries(test.insights.keys)
    .filter(([, { attempts }]) => attempts >= 8)
    .map(([key, { correct, attempts }]) => ({
      key,
      total: attempts,
      accuracy: Math.round((correct / attempts) * 100),
    }))
    .filter((metrics) => metrics.accuracy < 92)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)[0];

  if (weakKey) {
    return {
      title: `Focus on ${weakKey.key.toUpperCase()}`,
      detail: `${weakKey.accuracy}% accuracy across ${weakKey.total} presses. Slow down slightly when this key appears.`,
    };
  }

  const corrections = test.insights.correctionCount;
  if (corrections >= 4) {
    return {
      title: 'Make fewer corrections',
      detail: `You pressed backspace ${corrections} times. Try slowing down to make fewer corrections.`,
    };
  }

  return {
    title: 'Keep practicing',
    detail: 'Take this test again to compare results.',
  };
}
