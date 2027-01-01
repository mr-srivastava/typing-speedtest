import type { z } from 'zod';
import type { sessionSchema, totalsSchema } from './schema';

export type CumulativeStats = z.infer<typeof totalsSchema>;

/** A saved test: the scored result, the config it was taken with and compact telemetry. */
export type TestSession = z.infer<typeof sessionSchema>;

export type SavedTestConfig = TestSession['config'];
export type TestCounters = TestSession['counters'];
export type TestInsights = TestSession['insights'];
export type KeyTelemetry = TestInsights['keys'][string];
export type TypingErrorPair = TestInsights['errorPairs'][number];
export type PaceBucket = TestInsights['pace'][number];

export interface EnhancedStoredData {
  cumulative: CumulativeStats;
  /** Most recent compact test records, newest first. */
  recentSessions: TestSession[];
}
