import { z } from 'zod';
import { addToTotals } from './aggregate';
import { capChartPoints } from './cap-chart-points';
import { HISTORY_LIMIT, sessionSchema, totalsSchema } from './schema';
import type { CumulativeStats, EnhancedStoredData, TestSession } from './types';

export interface ReadHistory {
  data: EnhancedStoredData | null;
  /** True when some of the text could not be read, so saving `data` over it would lose it. */
  lossy: boolean;
}

const containerSchema = z.object({
  cumulative: z.unknown(),
  recentSessions: z.unknown(),
});

/** Totals as saved before the exact counters replaced the weighted averages. */
const oldTotalsSchema = z
  .object({
    totalTests: z.number(),
    firstTestDate: z.string(),
    totalTimeSpent: z.number(),
    exact: z.object({
      totalCorrectChars: z.number(),
      totalTypedChars: z.number(),
      totalBackspaces: z.number(),
      exactCorrectWords: z.number(),
      exactCompletedWords: z.number(),
    }),
  })
  .transform(({ exact, ...totals }) => ({
    ...totals,
    totalCorrectChars: exact.totalCorrectChars,
    totalTypedChars: exact.totalTypedChars,
    totalBackspaces: exact.totalBackspaces,
    totalCorrectWords: exact.exactCorrectWords,
    totalCompletedWords: exact.exactCompletedWords,
  }));

const anyTotalsSchema = z.union([totalsSchema, oldTotalsSchema]);

function totalsFrom(tests: TestSession[]): CumulativeStats | undefined {
  // Oldest first, so the first date comes from the oldest test.
  return tests.reduceRight<CumulativeStats | undefined>(addToTotals, undefined);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Reads saved history in either shape, keeping every test and total that can still be read. */
export function readHistory(text: string): ReadHistory {
  const json = parseJson(text);
  // A cleared history is saved as `null`.
  if (json === null) return { data: null, lossy: false };

  const container = containerSchema.safeParse(json);
  if (!container.success) return { data: null, lossy: true };

  const { recentSessions } = container.data;
  const isList = Array.isArray(recentSessions);
  const records: unknown[] = isList ? recentSessions : [];
  const tests = records
    .flatMap((record) => {
      const parsed = sessionSchema.safeParse(record);
      return parsed.success ? [capChartPoints(parsed.data)] : [];
    })
    .slice(0, HISTORY_LIMIT);

  const totals = anyTotalsSchema.safeParse(container.data.cumulative);
  const cumulative = totals.success ? totals.data : totalsFrom(tests);

  return {
    data: cumulative ? { cumulative, recentSessions: tests } : null,
    lossy: !isList || !totals.success || tests.length !== records.length,
  };
}
