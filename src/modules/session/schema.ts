import { z } from 'zod';

export const HISTORY_LIMIT = 30;

const count = z.number().finite().nonnegative();

const errorPairSchema = z.object({
  expected: z.string(),
  typed: z.string(),
  count,
});

const keyTelemetrySchema = z.object({
  attempts: count,
  correct: count,
  errorPairs: z.array(errorPairSchema),
});

const paceBucketSchema = z.object({
  second: count,
  typedChars: count,
  correctChars: count,
});

const insightsSchema = z.object({
  correctionCount: count,
  errorPairs: z.array(errorPairSchema),
  pace: z.array(paceBucketSchema),
  /** Keyed by the key that should have been pressed. */
  keys: z.record(z.string(), keyTelemetrySchema),
  pauses: z.object({ earlyAverageWpm: count, finalAverageWpm: count }),
});

const configSchema = z.object({
  mode: z.enum(['time', 'words']),
  timeSeconds: count,
  wordCount: count,
  language: z.string(),
  punctuationEnabled: z.boolean(),
  numbersEnabled: z.boolean(),
});

const countersSchema = z.object({
  correctChars: count,
  typedChars: count,
  backspaces: count,
  correctWords: count,
  completedWords: count,
});

/** One saved test. Unknown keys are stripped, so records in the old shape still parse. */
export const sessionSchema = z.object({
  wpm: z.number(),
  rawWpm: z.number(),
  testDuration: z.number(),
  consistency: count,
  wpmSeries: z.array(z.object({ second: count, wpm: count, rawWpm: count })),
  testDate: z.string(),
  config: configSchema,
  counters: countersSchema,
  insights: insightsSchema,
});

/** Lifetime totals over every test, including those no longer kept. */
export const totalsSchema = z.object({
  totalTests: count,
  firstTestDate: z.string(),
  totalTimeSpent: count,
  totalCorrectChars: count,
  totalTypedChars: count,
  totalBackspaces: count,
  totalCorrectWords: count,
  totalCompletedWords: count,
});
