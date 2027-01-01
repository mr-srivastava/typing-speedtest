/** Lines typed text up with the passage. Every rule about what a keystroke matched lives here. */

export interface AlignedKey {
  /** The passage character this key should have produced; empty for an extra key. */
  expected: string;
  correct: boolean;
}

export interface Alignment {
  /** One entry per typed character. */
  keys: AlignedKey[];
  /** One mark per passage character before the cursor: correct, wrong or missed. */
  marks: string;
  /** The next passage character to type. */
  cursor: number;
  correctWords: number;
  /** Words with at least one typed character. */
  totalWords: number;
  /** The last word is correct, or space was pressed to give up on it. */
  complete: boolean;
}

export const MARK = { correct: 'c', wrong: 'w', missed: 'm' } as const;

/**
 * Each key is matched using only the keys before it, so typing or deleting never re-marks earlier
 * text. A forgotten space is marked missed and typing carries on; an extra space does not move the
 * cursor. Anything else matches character by character.
 */
export function alignInput(passage: string, input: string): Alignment {
  const keys: AlignedKey[] = [];
  const marks: string[] = [];
  /** Passage positions where an extra key was typed inside a word. */
  const spoiled: number[] = [];
  let lastKeySpoiled = false;

  // By UTF-16 unit, so that `keys[i]` is always about `input[i]`.
  for (const char of input.split('')) {
    const cursor = marks.length;
    lastKeySpoiled = false;
    const expected = passage[cursor];

    if (expected === undefined || (char === ' ' && expected !== ' ')) {
      keys.push({ expected: '', correct: false });
      if (cursor > 0 && passage[cursor - 1] !== ' ') {
        spoiled.push(cursor);
        lastKeySpoiled = true;
      }
    } else if (expected === ' ' && char !== ' ' && char === passage[cursor + 1]) {
      keys.push({ expected: char, correct: true });
      marks.push(MARK.missed, MARK.correct);
    } else {
      keys.push({ expected, correct: char === expected });
      marks.push(char === expected ? MARK.correct : MARK.wrong);
    }
  }

  const cursor = marks.length;
  let correctWords = 0;
  let totalWords = 0;
  let lastWordStart = 0;
  let lastWordCorrect = false;

  for (const word of passage.matchAll(/[^ ]+/g)) {
    const start = word.index;
    const end = start + word[0].length;
    lastWordStart = start;
    if (start >= cursor) continue;

    // A wrong key where the space belongs is an extra letter on this word.
    let correct = end <= cursor && marks[end] !== MARK.wrong;
    for (let index = start; correct && index < end; index++) {
      correct = marks[index] === MARK.correct && !(index > start && spoiled.includes(index));
    }

    totalWords++;
    if (correct) correctWords++;
    if (end === passage.length) lastWordCorrect = correct;
  }

  // Space gives up on the last word only if it already had a mistake, so a stray one cannot end
  // the test.
  const mistaken =
    marks.slice(lastWordStart).some((mark) => mark !== MARK.correct) ||
    spoiled.slice(0, lastKeySpoiled ? -1 : undefined).some((index) => index > lastWordStart);
  const gaveUp = input.endsWith(' ') && cursor > lastWordStart && mistaken;

  return {
    keys,
    marks: marks.join(''),
    cursor,
    correctWords,
    totalWords,
    complete: passage.length > 0 && (lastWordCorrect || gaveUp),
  };
}
