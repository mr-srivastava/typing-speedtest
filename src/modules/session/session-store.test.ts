import { describe, expect, it } from 'vitest';
import { createInMemorySessionStore } from './adapters/in-memory';
import type { TestSession } from './types';

const config = {
  mode: 'time' as const,
  timeSeconds: 60,
  wordCount: 25,
  language: 'english' as const,
  punctuationEnabled: false,
  numbersEnabled: false,
};

const insights = {
  correctionCount: 0,
  errorPairs: [],
  pace: [],
  keys: {},
  pauses: { earlyAverageWpm: 0, finalAverageWpm: 0 },
};

function makeTest(overrides: Partial<TestSession> = {}): TestSession {
  return {
    wpm: 60,
    rawWpm: 65,
    testDate: '2026-01-01T00:00:00.000Z',
    testDuration: 60,
    consistency: 80,
    wpmSeries: [],
    config,
    counters: {
      correctChars: 285,
      typedChars: 300,
      backspaces: 2,
      correctWords: 57,
      completedWords: 60,
    },
    insights,
    ...overrides,
  };
}

describe('SessionStore (in-memory)', () => {
  it('starts the totals from the first test', () => {
    const store = createInMemorySessionStore();
    const test = makeTest();

    const data = store.recordTest(test);

    expect(data.recentSessions).toEqual([test]);
    expect(data.cumulative).toEqual({
      totalTests: 1,
      firstTestDate: test.testDate,
      totalTimeSpent: 60,
      totalCorrectChars: 285,
      totalTypedChars: 300,
      totalBackspaces: 2,
      totalCorrectWords: 57,
      totalCompletedWords: 60,
    });
  });

  it('adds later tests without changing the earlier history', () => {
    const store = createInMemorySessionStore();
    const first = store.recordTest(makeTest());
    const before = structuredClone(first);

    const second = store.recordTest(
      makeTest({ testDate: '2026-01-02T00:00:00.000Z', testDuration: 30 }),
    );

    expect(first).toEqual(before);
    expect(second.cumulative).toMatchObject({
      totalTests: 2,
      firstTestDate: '2026-01-01T00:00:00.000Z',
      totalTimeSpent: 90,
      totalCorrectChars: 570,
      totalCompletedWords: 120,
    });
  });

  it('round-trips recordTest → load', () => {
    const store = createInMemorySessionStore();
    const recorded = store.recordTest(makeTest());
    expect(store.load()).toBe(recorded);
  });

  it('retains only the 30 most recent compact sessions', () => {
    const store = createInMemorySessionStore();
    for (let index = 0; index < 31; index++) {
      store.recordTest(
        makeTest({ testDate: `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00.000Z` }),
      );
    }
    const data = store.load();
    expect(data?.recentSessions).toHaveLength(30);
    expect(data?.recentSessions[0]?.testDate).toBe('2026-01-31T00:00:00.000Z');
  });

  it('clears stored data', () => {
    const store = createInMemorySessionStore();
    store.recordTest(makeTest());
    store.clear();
    expect(store.load()).toBeNull();
  });
});
