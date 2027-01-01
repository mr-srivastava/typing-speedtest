import { addToTotals } from './aggregate';
import { HISTORY_LIMIT } from './schema';
import type { EnhancedStoredData, TestSession } from './types';

export function mergeTestRecord(
  current: EnhancedStoredData | null,
  test: TestSession,
): EnhancedStoredData {
  return {
    cumulative: addToTotals(current?.cumulative, test),
    recentSessions: [test, ...(current?.recentSessions ?? [])].slice(0, HISTORY_LIMIT),
  };
}
