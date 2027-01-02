import type { TestSession } from '@/modules/session/types';

export interface CoachingInsight {
  title: string;
  detail: string;
}

/** A key needs this many presses before it is judged. */
export const MIN_KEY_PRESSES = 5;
const WEAK_KEY_BELOW = 92;
/** Fewer seconds than this cannot show that the pace changed. */
const MIN_PACE_SECONDS = 6;

/** The least accurate key with enough presses; the more pressed one wins a tie. */
export function weakestKey(keys: TestSession['insights']['keys']): string | undefined {
  return Object.entries(keys)
    .filter(([, { attempts }]) => attempts >= MIN_KEY_PRESSES)
    .sort(
      ([, a], [, b]) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts,
    )[0]?.[0];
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
  if (
    test.insights.pace.length >= MIN_PACE_SECONDS &&
    pace.finalAverageWpm + 8 < pace.earlyAverageWpm
  ) {
    return {
      title: 'Finish with the same rhythm',
      detail: `Your pace fell from ${pace.earlyAverageWpm} to ${pace.finalAverageWpm} raw WPM near the end. Try to keep one pace.`,
    };
  }

  const key = weakestKey(test.insights.keys);
  if (key) {
    const { correct, attempts } = test.insights.keys[key];
    const accuracy = Math.round((correct / attempts) * 100);
    if (accuracy < WEAK_KEY_BELOW) {
      return {
        title: `Focus on ${key.toUpperCase()}`,
        detail: `${accuracy}% accuracy across ${attempts} presses. Slow down slightly when this key appears.`,
      };
    }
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
