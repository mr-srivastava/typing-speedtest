/** Every per-test number, worked out from the passage, the final text and the keystroke log. */

import type { TestInsights } from '@/modules/session/types';
import { alignInput, type Alignment } from './alignment';
import type { TypingEventLog } from './event-log';
import { calculateWpm } from './scoring';

type KeyTelemetry = TestInsights['keys'][string];
type PaceBucket = TestInsights['pace'][number];

/** The counts shown while typing and scored at the end. */
export function countTyped(alignment: Alignment, typedChars: number) {
  return {
    correctWordCount: alignment.correctWords,
    totalWordCount: alignment.totalWords,
    correctChars: alignment.keys.filter((key) => key.correct).length,
    typedChars,
  };
}

export interface WpmSeriesPoint {
  second: number;
  wpm: number;
  rawWpm: number;
}

/**
 * Per-second WPM/raw-WPM from char/backspace deltas. The last point takes every remaining event, so
 * a keystroke landing as the timer fires never becomes a near-empty extra second.
 * `durationSeconds` is set when a timed test ran out.
 */
export function deriveWpmSeries(log: TypingEventLog, durationSeconds?: number): WpmSeriesPoint[] {
  if (log.length === 0) {
    return [];
  }

  const lastMs = log[log.length - 1].t;
  const endMs = durationSeconds === undefined ? lastMs : durationSeconds * 1000;
  // A final fragment under half a second joins the second before it.
  const totalSeconds = Math.max(1, Math.round(endMs / 1000));
  const lastWindowSeconds =
    totalSeconds === 1 ? Math.max(1, endMs / 1000) : (endMs - (totalSeconds - 1) * 1000) / 1000;

  let typedChars = 0;
  let correctChars = 0;
  let prevTyped = 0;
  let prevCorrect = 0;
  let eventIndex = 0;

  const series: WpmSeriesPoint[] = [];

  for (let second = 1; second <= totalSeconds; second++) {
    const isLast = second === totalSeconds;
    const boundaryMs = isLast ? Infinity : second * 1000;
    const windowSeconds = isLast ? lastWindowSeconds : 1;

    while (eventIndex < log.length && log[eventIndex].t <= boundaryMs) {
      const event = log[eventIndex];
      if (event.type === 'char') {
        typedChars++;
        if (event.correct) correctChars++;
      } else {
        typedChars = Math.max(0, typedChars - 1);
        if (event.wasCorrect) correctChars = Math.max(0, correctChars - 1);
      }
      eventIndex++;
    }

    const deltaTyped = Math.max(0, typedChars - prevTyped);
    const deltaCorrect = Math.max(0, correctChars - prevCorrect);
    prevTyped = typedChars;
    prevCorrect = correctChars;

    series.push({
      second,
      wpm: calculateWpm(deltaCorrect, windowSeconds),
      rawWpm: calculateWpm(deltaTyped, windowSeconds),
    });
  }

  return series;
}

/**
 * Monkeytype-style consistency: 100 * (1 - coefficient of variation) of the
 * per-second raw WPM, clamped to [0, 100]. Higher = more even pacing.
 */
export function deriveConsistency(series: WpmSeriesPoint[]): number {
  if (series.length === 0) {
    return 0;
  }

  const values = series.map((point) => point.rawWpm);
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  if (mean <= 0) {
    return 0;
  }

  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);
  const consistency = 100 * (1 - stdDev / mean);

  return Math.max(0, Math.min(100, Math.round(consistency)));
}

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

/** Keeps what the log is worth without saving every keystroke. */
export function deriveInsights(eventLog: TypingEventLog, series: WpmSeriesPoint[]): TestInsights {
  const pairs = new Map<string, { expected: string; typed: string; count: number }>();
  const pairsByExpected = new Map<
    string,
    Map<string, { expected: string; typed: string; count: number }>
  >();
  const keys: Record<string, KeyTelemetry> = {};
  let correctionCount = 0;

  for (const event of eventLog) {
    if (event.type === 'backspace') {
      // One delete is one correction, however many characters it took.
      if (!event.continued) correctionCount++;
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
    // Case only matters when it is the whole mistake.
    const caseOnly = event.char.toLowerCase() === expected;
    const miss = caseOnly
      ? { expected: event.expected, typed: event.char }
      : { expected, typed: event.char.toLowerCase() };
    const id = `${miss.expected}\u0000${miss.typed}`;
    const pair = pairs.get(id) ?? { ...miss, count: 0 };
    pair.count++;
    pairs.set(id, pair);
    const expectedPairs = pairsByExpected.get(expected) ?? new Map();
    expectedPairs.set(id, pair);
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

/** `durationSeconds` is set when a timed test ran out. */
export function measureTest(
  passage: string,
  input: string,
  log: TypingEventLog,
  durationSeconds?: number,
) {
  const wpmSeries = deriveWpmSeries(log, durationSeconds);
  return {
    ...countTyped(alignInput(passage, input), input.length),
    wpmSeries,
    consistency: deriveConsistency(wpmSeries),
    insights: deriveInsights(log, wpmSeries),
  };
}
