import type { TestTiming } from './config';

/** Standard typing WPM: 5 characters count as one word. */
export function calculateWpm(charCount: number, elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 0;
  return Math.round(charCount / 5 / (elapsedSeconds / 60));
}

/** The accuracy shown to users. */
export function calculateCharacterAccuracy(correctChars: number, typedChars: number): number {
  if (typedChars === 0) return 0;
  return Math.round((correctChars / typedChars) * 100);
}

/** Elapsed test time for WPM, with a one-second floor. */
export function resolveTestElapsedSeconds(timing: TestTiming): number {
  return Math.max(1, timing.elapsedSeconds);
}
