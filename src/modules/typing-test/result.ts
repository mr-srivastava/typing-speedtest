import type { TestTiming } from './config';
import { calculateWpm, resolveTestElapsedSeconds } from './scoring';
import type { WpmSeriesPoint } from './measure';

/** Final, frontend-agnostic metrics for one completed typing test. */
export type TypingTestResult = {
  wpm: number;
  rawWpm: number;
  testDuration: number;
  consistency: number;
  wpmSeries: WpmSeriesPoint[];
};

export type TypingTestResultInput = TestTiming & {
  correctWordCount: number;
  totalWordCount: number;
  correctChars: number;
  typedChars: number;
  consistency: number;
  wpmSeries: WpmSeriesPoint[];
};

export function buildTypingTestResult(input: TypingTestResultInput): TypingTestResult {
  const testDuration = resolveTestElapsedSeconds(input);

  return {
    wpm: calculateWpm(input.correctChars, testDuration),
    rawWpm: calculateWpm(input.typedChars, testDuration),
    testDuration,
    consistency: input.consistency,
    wpmSeries: input.wpmSeries,
  };
}
