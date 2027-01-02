import { alignInput } from './alignment';

/** Timestamped keystroke log, derived by diffing consecutive `input` values instead of raw key events. */

export type TypingLogEvent =
  | { type: 'char'; t: number; char: string; expected: string; correct: boolean }
  /** `continued` marks the further characters removed by the same delete. */
  | { type: 'backspace'; t: number; wasCorrect: boolean; continued?: boolean };

export type TypingEventLog = TypingLogEvent[];

/** Diffs `prevInput` -> `nextInput` into 0+ timestamped events, handling multi-char deltas like paste or IME commit. */
export function diffInputToEvents(
  prevInput: string,
  nextInput: string,
  referenceText: string,
  t: number,
): TypingLogEvent[] {
  if (prevInput === nextInput) {
    return [];
  }

  let prefixLen = 0;
  const maxPrefix = Math.min(prevInput.length, nextInput.length);
  while (prefixLen < maxPrefix && prevInput[prefixLen] === nextInput[prefixLen]) {
    prefixLen++;
  }

  const previous = alignInput(referenceText, prevInput).keys;
  const next = alignInput(referenceText, nextInput).keys;

  // Removed from the end backward.
  const removed = previous
    .slice(prefixLen)
    .toReversed()
    .map(({ correct }, index): TypingLogEvent => ({
      type: 'backspace',
      t,
      wasCorrect: correct,
      ...(index > 0 && { continued: true }),
    }));
  const added = next.slice(prefixLen).map(({ expected, correct }, index): TypingLogEvent => ({
    type: 'char',
    t,
    char: nextInput[prefixLen + index],
    expected,
    correct,
  }));

  return [...removed, ...added];
}
