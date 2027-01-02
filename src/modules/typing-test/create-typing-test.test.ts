import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TEST_CONFIG, type TestConfig } from './config';
import { createTypingTest, type TypingTest } from './create-typing-test';

const SAMPLE = 'hello world';

/** Resolves once the passage has loaded. */
function ready(test: TypingTest): Promise<void> {
  return new Promise((resolve) => {
    if (test.getState().phase === 'idle') return resolve();
    const unsubscribe = test.subscribe(() => {
      if (test.getState().phase !== 'idle') return;
      unsubscribe();
      resolve();
    });
  });
}

async function createTest(overrides: Partial<TestConfig> = {}): Promise<TypingTest> {
  const test = createTypingTest({
    testConfig: { ...DEFAULT_TEST_CONFIG, ...overrides },
    getReferenceText: async () => SAMPLE,
  });
  await ready(test);
  return test;
}

describe('createTypingTest', () => {
  afterEach(() => vi.useRealTimers());

  it('loads then starts idle, and becomes active on first input', async () => {
    const test = await createTest();
    expect(test.getState().phase).toBe('idle');
    expect(test.getState().referenceText).toBe(SAMPLE);

    test.dispatch({ type: 'input', value: 'h' });

    const state = test.getState();
    expect(state.phase).toBe('active');
    expect(state.input).toBe('h');
  });

  it('notifies subscribers with a stable current state after each transition', async () => {
    const test = await createTest();
    let notifications = 0;
    const unsubscribe = test.subscribe(() => notifications++);

    const beforeInput = test.getState();
    expect(test.getState()).toBe(beforeInput);

    test.dispatch({ type: 'input', value: 'h' });

    expect(notifications).toBeGreaterThan(0);
    expect(test.getState().phase).toBe('active');
    unsubscribe();
  });

  it('finishes with a snapshot when input is complete', async () => {
    const test = await createTest();
    test.dispatch({ type: 'input', value: SAMPLE });

    const state = test.getState();
    expect(state.phase).toBe('finished');
    expect(state.snapshot).toMatchObject({
      correctWordCount: 2,
      totalWordCount: 2,
      correctChars: SAMPLE.length,
      typedChars: SAMPLE.length,
      timerRemaining: 60,
      timerDuration: 60,
      mode: 'time',
      config: DEFAULT_TEST_CONFIG,
    });
    expect(state.eventLog.length).toBe(SAMPLE.length);
    expect(state.snapshot?.wpmSeries.length).toBeGreaterThan(0);
    expect(typeof state.snapshot?.consistency).toBe('number');
    expect(state.snapshot?.result).toMatchObject({
      wpm: 132,
      rawWpm: 132,
      testDuration: 1,
    });
  });

  it('resets all state on restart', async () => {
    const test = await createTest();
    test.dispatch({ type: 'input', value: 'hel' });
    test.dispatch({ type: 'restart' });
    await ready(test);

    const state = test.getState();
    expect(state.phase).toBe('idle');
    expect(state.input).toBe('');
    expect(state.mode).toBe('time');
    if (state.mode === 'time') {
      expect(state.timerRemaining).toBe(60);
    }
    expect(state.correctWordCount).toBe(0);
    expect(state.totalWordCount).toBe(0);
    expect(state.correctChars).toBe(0);
    expect(state.typedChars).toBe(0);
    expect(state.eventLog).toEqual([]);
    expect(state.snapshot).toBeNull();
  });

  it('finishes with timerRemaining=0 when the countdown reaches zero', async () => {
    const test = await createTest({ timeSeconds: 2 });
    vi.useFakeTimers();
    test.dispatch({ type: 'input', value: 'h' });
    expect(test.getState().phase).toBe('active');

    vi.advanceTimersByTime(1000);
    const midState = test.getState();
    expect(midState.mode).toBe('time');
    if (midState.mode === 'time') {
      expect(midState.timerRemaining).toBe(1);
    }
    expect(midState.phase).toBe('active');

    vi.advanceTimersByTime(1000);
    const state = test.getState();
    expect(state.phase).toBe('finished');
    expect(state.mode).toBe('time');
    if (state.mode === 'time') {
      expect(state.timerRemaining).toBe(0);
    }
    expect(state.snapshot?.mode).toBe('time');
    if (state.snapshot?.mode === 'time') {
      expect(state.snapshot.timerRemaining).toBe(0);
    }
    expect(state.snapshot?.correctWordCount).toBe(0);
  });

  it('ignores input after finished', async () => {
    const test = await createTest();
    test.dispatch({ type: 'input', value: SAMPLE });
    const finished = test.getState();

    test.dispatch({ type: 'input', value: SAMPLE + 'x' });

    expect(test.getState().input).toBe(finished.input);
    expect(test.getState().phase).toBe('finished');
  });

  it('counts elapsed seconds upward in word mode instead of a countdown', async () => {
    const test = await createTest({ mode: 'words', wordCount: 2 });
    const initial = test.getState();
    expect(initial.mode).toBe('words');
    if (initial.mode === 'words') {
      expect(initial.elapsedSeconds).toBe(0);
    }

    vi.useFakeTimers();
    test.dispatch({ type: 'input', value: 'h' });
    vi.advanceTimersByTime(2000);

    const state = test.getState();
    expect(state.phase).toBe('active');
    expect(state.mode).toBe('words');
    if (state.mode === 'words') {
      expect(state.elapsedSeconds).toBe(2);
    }
  });

  it('finishes word mode on matching input length', async () => {
    const test = await createTest({ mode: 'words', wordCount: 2 });
    test.dispatch({ type: 'input', value: SAMPLE });

    const state = test.getState();
    expect(state.phase).toBe('finished');
    expect(state.snapshot?.mode).toBe('words');
  });

  it('reconfigure swaps the test config and regenerates the reference text', async () => {
    const test = await createTest();
    test.dispatch({ type: 'reconfigure', config: { ...DEFAULT_TEST_CONFIG, mode: 'words' } });
    await ready(test);

    const state = test.getState();
    expect(state.phase).toBe('idle');
    expect(state.mode).toBe('words');
    expect(state.config.mode).toBe('words');
  });

  it('enters an error state when reference-text loading fails and can restart', async () => {
    let attempt = 0;
    const test = createTypingTest({
      testConfig: DEFAULT_TEST_CONFIG,
      getReferenceText: async () => {
        attempt++;
        if (attempt === 1) {
          throw new Error('word list unavailable');
        }
        return SAMPLE;
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(test.getState().phase).toBe('error');
    expect(test.getState().loadError).toContain('word list unavailable');

    test.dispatch({ type: 'restart' });
    await ready(test);

    expect(test.getState().phase).toBe('idle');
    expect(test.getState().referenceText).toBe(SAMPLE);
  });

  it('with autoStart false, stays loading with no text until start() is called', async () => {
    let loads = 0;
    const test = createTypingTest({
      testConfig: DEFAULT_TEST_CONFIG,
      getReferenceText: async () => {
        loads++;
        return SAMPLE;
      },
      autoStart: false,
    });

    expect(test.getState().phase).toBe('loading');
    expect(test.getState().referenceText).toBe('');
    expect(loads).toBe(0);

    test.start();
    await ready(test);

    expect(loads).toBe(1);
    expect(test.getState().phase).toBe('idle');
    expect(test.getState().referenceText).toBe(SAMPLE);
  });
});
