import { describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CONFIG, type TestConfig } from './config';
import { createTypingTest } from './create-typing-test';

const PASSAGE = 'the cat sat';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function start(passage = PASSAGE, config: Partial<TestConfig> = { mode: 'words' }) {
  const test = createTypingTest({
    testConfig: { ...DEFAULT_TEST_CONFIG, ...config },
    getReferenceText: async () => passage,
  });
  await settle();
  return test;
}

/** Types one key at a time, as a person would. */
function type(test: Awaited<ReturnType<typeof start>>, text: string) {
  for (const char of text) {
    test.dispatch({ type: 'input', value: test.getState().input + char });
  }
  return test.getState();
}

describe('lining typed text up with the passage', () => {
  it('carries on after a forgotten space', async () => {
    const state = type(await start(), 'thecat sat');

    expect(state).toMatchObject({
      phase: 'finished',
      correctWordCount: 3,
      totalWordCount: 3,
      correctChars: 10,
      typedChars: 10,
    });
  });

  it('counts an extra space as one mistake and stays in line', async () => {
    const state = type(await start(), 'the  cat sat');

    expect(state).toMatchObject({
      phase: 'finished',
      correctWordCount: 3,
      correctChars: 11,
      typedChars: 12,
    });
  });

  it('does not count a word with a space typed inside it', async () => {
    const state = type(await start(), 'th e cat');

    expect(state).toMatchObject({ correctWordCount: 1, totalWordCount: 2 });
  });

  it('records a backspace against the same character it typed', async () => {
    const test = await start();
    type(test, 'thec');

    test.dispatch({ type: 'input', value: 'the' });

    expect(test.getState().correctChars).toBe(3);
    expect(test.getState().eventLog.at(-1)).toMatchObject({ wasCorrect: true });
  });

  it('waits on a wrong last word until space, then finishes', async () => {
    const test = await start();

    expect(type(test, 'the cat sax').phase).toBe('active');
    expect(type(test, ' ').phase).toBe('finished');
    expect(test.getState().correctWordCount).toBe(2);
  });

  it('lets space end a last word that is missing a letter', async () => {
    const state = type(await start(), 'the cat st ');

    expect(state.phase).toBe('finished');
  });

  it('does not end on a stray space in a last word with no mistake', async () => {
    expect(type(await start('cat'), 'c ').phase).toBe('active');
    expect(type(await start(), 'the cat sa ').phase).toBe('active');
    expect(type(await start('cat'), 'ca t ').phase).toBe('finished');
  });

  it('does not count a word with an extra letter on the end', async () => {
    const state = type(await start(), 'thee cat');

    expect(state).toMatchObject({ correctWordCount: 1, totalWordCount: 2 });
  });

  it('keeps logging keys after an emoji', async () => {
    const test = await start('abcd');

    test.dispatch({ type: 'input', value: 'a🙂' });
    test.dispatch({ type: 'input', value: 'a🙂d' });

    expect(test.getState().eventLog).toHaveLength(4);
  });

  it('does not finish on the space before the last word', async () => {
    expect(type(await start(), 'the cat ').phase).toBe('active');
  });
});

describe('a timed test running low on text', () => {
  it('adds more words and keeps going', async () => {
    const test = await start('ab cd', { mode: 'time' });

    type(test, 'ab');
    await settle();
    const state = type(test, ' cd');

    expect(state.phase).toBe('active');
    expect(state.referenceText.startsWith('ab cd ab cd')).toBe(true);
  });

  it('does not add words to a words test', async () => {
    const test = await start('ab cd');

    type(test, 'ab');
    await settle();

    expect(test.getState().referenceText).toBe('ab cd');
  });
});
