export function splitWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
}

/** Calculates accuracy against reference words already prepared when a test loads. */
export function countWordAccuracyFromReferenceWords(
  referenceWords: readonly string[],
  input: string,
): { correct: number; total: number } {
  const typedWords = splitWords(input);

  let correct = 0;
  for (let i = 0; i < typedWords.length; i++) {
    if (i < referenceWords.length && typedWords[i] === referenceWords[i]) {
      correct++;
    }
  }

  return { correct, total: typedWords.length };
}

export function isTestComplete(referenceText: string, input: string): boolean {
  return input.length === referenceText.length;
}
