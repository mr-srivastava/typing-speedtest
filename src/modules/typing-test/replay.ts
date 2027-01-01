import type { TypingEventLog } from './event-log';
import { calculateWpm } from './scoring';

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
