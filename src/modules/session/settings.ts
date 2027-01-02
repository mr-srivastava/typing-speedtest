import { z } from 'zod';
import {
  LANGUAGES,
  TIME_PRESETS,
  WORD_COUNT_PRESETS,
  type TestConfig,
} from '@/modules/typing-test';
import { logWarning } from '@/shared/lib/log';

const SETTINGS_KEY = 'octane-type-settings';

const settingsSchema = z.object({
  mode: z.enum(['time', 'words']),
  timeSeconds: z.literal(TIME_PRESETS),
  wordCount: z.literal(WORD_COUNT_PRESETS),
  punctuationEnabled: z.boolean(),
  numbersEnabled: z.boolean(),
  language: z.enum(LANGUAGES.map((language) => language.code)),
}) satisfies z.ZodType<TestConfig>;

/** The settings last chosen on this device, or `fallback`. */
export function loadSettings(fallback: TestConfig): TestConfig {
  try {
    const text = globalThis.localStorage.getItem(SETTINGS_KEY);
    return text ? settingsSchema.parse(JSON.parse(text)) : fallback;
  } catch (error) {
    logWarning('Failed to read settings from localStorage:', error);
    return fallback;
  }
}

export function saveSettings(config: TestConfig): void {
  try {
    globalThis.localStorage.setItem(SETTINGS_KEY, JSON.stringify(config));
  } catch (error) {
    logWarning('Failed to save settings to localStorage:', error);
  }
}
