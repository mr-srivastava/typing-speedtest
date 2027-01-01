import type { TypingEventLog, WpmSeriesPoint } from '@/modules/typing-test';
import type { KeyTelemetry, PaceBucket, TestInsights } from '@/modules/session/types';

function createPaceBuckets(log: TypingEventLog, series: WpmSeriesPoint[]): PaceBucket[] {
  const buckets = series.map((point) => ({
    second: point.second,
    typedChars: 0,
    correctChars: 0,
  }));
  for (const event of log) {
    const second = Math.max(0, Math.ceil(event.t / 1000) - 1);
    const bucket = buckets[Math.min(second, buckets.length - 1)];
    if (!bucket || event.type === 'backspace') continue;
    bucket.typedChars++;
    if (event.correct) bucket.correctChars++;
  }
  return buckets;
}

function average(values: number[]): number {
  return values.length === 0
    ? 0
    : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** Keep event-log value without persisting every keystroke. */
export function deriveTestInsights(
  eventLog: TypingEventLog,
  series: WpmSeriesPoint[],
): TestInsights {
  const pairs = new Map<string, { expected: string; typed: string; count: number }>();
  const pairsByExpected = new Map<
    string,
    Map<string, { expected: string; typed: string; count: number }>
  >();
  const keys: Record<string, KeyTelemetry> = {};
  let correctionCount = 0;

  for (const event of eventLog) {
    if (event.type === 'backspace') {
      correctionCount++;
      continue;
    }
    const expected = event.expected.toLowerCase();
    if (/^[a-z]$/.test(expected)) {
      const key = keys[expected] ?? { attempts: 0, correct: 0, errorPairs: [] };
      key.attempts++;
      if (event.correct) key.correct++;
      keys[expected] = key;
    }
    // Extra keys have no expected character, and spaces are not reported as mistakes.
    if (event.correct || !event.expected.trim() || event.char === ' ') continue;
    const key = `${event.expected}\u0000${event.char}`;
    const current = pairs.get(key);
    const pair = current
      ? { ...current, count: current.count + 1 }
      : { expected: event.expected, typed: event.char, count: 1 };
    pairs.set(key, pair);
    const expectedPairs = pairsByExpected.get(expected) ?? new Map();
    expectedPairs.set(event.char, pair);
    pairsByExpected.set(expected, expectedPairs);
  }

  const errorPairs = [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  for (const [key, telemetry] of Object.entries(keys)) {
    telemetry.errorPairs = [...(pairsByExpected.get(key)?.values() ?? [])]
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }
  const pace = createPaceBuckets(eventLog, series);
  const rawWpm = series.map((point) => point.rawWpm);
  const third = Math.ceil(rawWpm.length / 3);

  return {
    correctionCount,
    errorPairs,
    pace,
    keys,
    pauses: {
      earlyAverageWpm: average(rawWpm.slice(0, third)),
      finalAverageWpm: average(rawWpm.slice(third * 2)),
    },
  };
}
