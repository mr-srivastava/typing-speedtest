import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveLiveTypingAnalytics } from './analytics';
import { DEFAULT_TEST_CONFIG, type TestConfig } from './config';
import { createTypingTest } from './create-typing-test';

const PASSAGE = 'abcde abcde abcde abcd'.padEnd(200, ' x');

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

async function start(config: Partial<TestConfig>, passage = PASSAGE) {
  const test = createTypingTest({
    testConfig: { ...DEFAULT_TEST_CONFIG, ...config },
    getReferenceText: async () => passage,
  });
  await vi.advanceTimersByTimeAsync(0);
  return test;
}

describe('test timing', () => {
  it('scores a words test on its exact duration', async () => {
    const passage = 'abcde abcde abcde ab';
    const test = await start({ mode: 'words' }, passage);

    test.dispatch({ type: 'input', value: passage.slice(0, 1) });
    await vi.advanceTimersByTimeAsync(3990);
    test.dispatch({ type: 'input', value: passage });

    expect(test.getState().snapshot?.result).toMatchObject({ testDuration: 3.99, wpm: 60 });
  });

  it('charts a test just over a second at the same speed as the score', async () => {
    const passage = 'abcde abcde';
    const test = await start({ mode: 'words' }, passage);

    test.dispatch({ type: 'input', value: passage.slice(0, 1) });
    await vi.advanceTimersByTimeAsync(1400);
    test.dispatch({ type: 'input', value: passage });

    const snapshot = test.getState().snapshot;
    expect(snapshot?.wpmSeries).toEqual([{ second: 1, wpm: 94, rawWpm: 94 }]);
    expect(snapshot?.result.wpm).toBe(94);
  });

  it('never reads negative time when the system clock steps back', async () => {
    vi.setSystemTime(60_000);
    const test = await start({ mode: 'time', timeSeconds: 15 });
    test.dispatch({ type: 'input', value: 'a' });

    vi.setSystemTime(55_000);
    test.dispatch({ type: 'input', value: 'ab' });

    expect(test.getState()).toMatchObject({ elapsedSeconds: 0, timerRemaining: 15 });
  });

  it('keeps live WPM steady for steady typing', async () => {
    const test = await start({ mode: 'words' });
    const seen: number[] = [];

    // One character every 200ms is 60 WPM.
    for (let length = 1; length <= 16; length++) {
      test.dispatch({ type: 'input', value: PASSAGE.slice(0, length) });
      if (length > 5) seen.push(deriveLiveTypingAnalytics(test.getState()).wpm);
      await vi.advanceTimersByTimeAsync(200);
    }

    expect(Math.max(...seen)).toBeLessThanOrEqual(72);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(60);
  });

  it('counts down and ends a timed test on its own', async () => {
    const test = await start({ mode: 'time', timeSeconds: 3 });
    test.dispatch({ type: 'input', value: 'a' });

    await vi.advanceTimersByTimeAsync(1000);
    expect(test.getState()).toMatchObject({ phase: 'active', timerRemaining: 2 });

    await vi.advanceTimersByTimeAsync(2000);
    expect(test.getState()).toMatchObject({ phase: 'finished', timerRemaining: 0 });
    expect(test.getState().snapshot?.result.testDuration).toBe(3);
  });

  it('ignores a key pressed after the deadline when the clock stalled', async () => {
    const test = await start({ mode: 'time', timeSeconds: 15 });
    test.dispatch({ type: 'input', value: 'a' });

    // The machine slept: time passed, but no timer fired.
    vi.setSystemTime(60_000);
    test.dispatch({ type: 'input', value: 'ab' });

    const state = test.getState();
    expect(state.phase).toBe('finished');
    expect(state.input).toBe('a');
    expect(state.snapshot?.result.testDuration).toBe(15);
    expect(state.snapshot?.wpmSeries).toHaveLength(15);
  });

  it('counts idle time in a words test', async () => {
    const passage = 'ab';
    const test = await start({ mode: 'words' }, passage);
    test.dispatch({ type: 'input', value: 'a' });

    vi.setSystemTime(60_000);
    test.dispatch({ type: 'input', value: 'ab' });

    expect(test.getState().snapshot?.result.testDuration).toBe(60);
  });

  it('stops the clock on restart', async () => {
    const test = await start({ mode: 'words' });
    test.dispatch({ type: 'input', value: 'a' });

    test.dispatch({ type: 'restart' });
    await vi.advanceTimersByTimeAsync(5000);

    expect(test.getState()).toMatchObject({ phase: 'idle', elapsedSeconds: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });
});
