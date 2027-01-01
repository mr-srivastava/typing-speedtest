import type { LanguageCode } from './word-lists';

export type TestMode = 'time' | 'words';

/** Keep both values when switching modes. */
export interface TestConfig {
  mode: TestMode;
  timeSeconds: number;
  wordCount: number;
  punctuationEnabled: boolean;
  numbersEnabled: boolean;
  language: LanguageCode;
}

/**
 * `elapsedSeconds` is the exact time since the first key. Time mode also counts down in whole
 * seconds.
 */
export type TestTiming = { elapsedSeconds: number } & (
  | { mode: 'time'; timerRemaining: number; timerDuration: number }
  | { mode: 'words' }
);

export const TIME_PRESETS = [15, 30, 60, 120] as const;
export const WORD_COUNT_PRESETS = [10, 25, 50, 100] as const;

export const DEFAULT_TEST_CONFIG: TestConfig = {
  mode: 'time',
  timeSeconds: 60,
  wordCount: 25,
  punctuationEnabled: false,
  numbersEnabled: false,
  language: 'english',
};
