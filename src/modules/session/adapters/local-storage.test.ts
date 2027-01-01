import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestSession } from '../types';
import { createLocalStorageSessionStore } from './local-storage';

const OLD_KEY = 'octane-type-last-session';
const KEY = 'octane-type-history';
const BACKUP_KEY = 'octane-type-history-backup';

const items = new Map<string, string>();
let failWrites = false;
const storage = {
  getItem: (key: string) => items.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (failWrites) throw new Error('quota');
    items.set(key, value);
  },
  removeItem: (key: string) => items.delete(key),
};

beforeEach(() => {
  items.clear();
  failWrites = false;
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { localStorage: storage });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeTest(day: number): TestSession {
  return {
    wpm: 60,
    rawWpm: 65,
    testDuration: 60,
    consistency: 80,
    wpmSeries: [],
    testDate: `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`,
    config: {
      mode: 'time',
      timeSeconds: 60,
      wordCount: 25,
      language: 'english',
      punctuationEnabled: false,
      numbersEnabled: false,
    },
    counters: {
      correctChars: 300,
      typedChars: 325,
      backspaces: 2,
      correctWords: 57,
      completedWords: 60,
    },
    insights: {
      correctionCount: 2,
      errorPairs: [],
      pace: [],
      keys: {},
      pauses: { earlyAverageWpm: 0, finalAverageWpm: 0 },
    },
  };
}

/** The shape saved under the old key. */
function oldData(tests: unknown[]) {
  return {
    lastSession: tests[0],
    recentSessions: tests,
    cumulative: {
      totalTests: 40,
      totalWordsTyped: 2400,
      totalTimeSpent: 2400,
      totalCorrectWords: 2280,
      weightedWPM: 60,
      weightedRawWPM: 65,
      weightedAccuracy: 95,
      weightedConsistency: 80,
      weightedBurst: 90,
      letterStats: {},
      firstTestDate: '2025-12-01T00:00:00.000Z',
      lastTestDate: '2026-01-02T00:00:00.000Z',
      exact: {
        totalCorrectChars: 12000,
        totalTypedChars: 13000,
        totalBackspaces: 80,
        exactDurationSeconds: 2400,
        exactCorrectWords: 2280,
        exactCompletedWords: 2400,
        exactTestCount: 40,
      },
    },
  };
}

const stored = () => JSON.parse(items.get(KEY) ?? 'null');

describe('local storage history', () => {
  it('converts old data into the new key without touching the old one', () => {
    const old = JSON.stringify(oldData([makeTest(2), makeTest(1)]));
    items.set(OLD_KEY, old);
    const store = createLocalStorageSessionStore();

    expect(store.load()?.cumulative).toEqual({
      totalTests: 40,
      firstTestDate: '2025-12-01T00:00:00.000Z',
      totalTimeSpent: 2400,
      totalCorrectChars: 12000,
      totalTypedChars: 13000,
      totalBackspaces: 80,
      totalCorrectWords: 2280,
      totalCompletedWords: 2400,
    });
    store.recordTest(makeTest(3));

    expect(stored().recentSessions).toHaveLength(3);
    expect(stored().cumulative.totalTests).toBe(41);
    expect(items.get(OLD_KEY)).toBe(old);
  });

  it('caps the chart points of a very long test saved earlier', () => {
    const points = Array.from({ length: 28_800 }, (_, index) => ({ second: index + 1 }));
    const long = makeTest(1);
    long.wpmSeries = points.map((point) => ({ ...point, wpm: 60, rawWpm: 60 }));
    long.insights.pace = points.map((point) => ({ ...point, typedChars: 0, correctChars: 0 }));
    items.set(OLD_KEY, JSON.stringify(oldData([long])));

    createLocalStorageSessionStore().recordTest(makeTest(2));

    expect(stored().recentSessions[1].wpmSeries).toHaveLength(600);
    expect(stored().recentSessions[1].insights.pace).toHaveLength(600);
  });

  it('skips a bad record and keeps the rest', () => {
    items.set(OLD_KEY, JSON.stringify(oldData([makeTest(2), { ...makeTest(1), wpm: null }])));

    const data = createLocalStorageSessionStore().load();

    expect(data?.recentSessions.map((test) => test.testDate)).toEqual([makeTest(2).testDate]);
    expect(data?.cumulative.totalTests).toBe(40);
  });

  it('rebuilds unreadable totals from the readable tests', () => {
    items.set(
      OLD_KEY,
      JSON.stringify({ ...oldData([makeTest(2), makeTest(1)]), cumulative: null }),
    );

    expect(createLocalStorageSessionStore().load()?.cumulative).toMatchObject({
      totalTests: 2,
      firstTestDate: makeTest(1).testDate,
      totalTimeSpent: 120,
      totalTypedChars: 650,
    });
  });

  it('leaves unreadable old data in place', () => {
    items.set(OLD_KEY, '{not json');
    const store = createLocalStorageSessionStore();

    expect(store.load()).toBeNull();
    store.recordTest(makeTest(1));

    expect(items.get(OLD_KEY)).toBe('{not json');
  });

  it('backs up unreadable text before saving over it', () => {
    items.set(KEY, '{not json');

    createLocalStorageSessionStore().recordTest(makeTest(1));

    expect(items.get(BACKUP_KEY)).toBe('{not json');
    expect(stored().recentSessions).toHaveLength(1);
  });

  it('does not save over unreadable text when the backup fails', () => {
    items.set(KEY, '{not json');
    failWrites = true;

    createLocalStorageSessionStore().recordTest(makeTest(1));

    expect(items.get(KEY)).toBe('{not json');
  });

  it('keeps tests saved by another tab', () => {
    const first = createLocalStorageSessionStore();
    const second = createLocalStorageSessionStore();
    first.load();
    second.load();

    first.recordTest(makeTest(1));
    const data = second.recordTest(makeTest(2));

    expect(data.recentSessions).toHaveLength(2);
    expect(data.cumulative.totalTests).toBe(2);
  });

  it('keeps unsaved tests in memory when storage is full', () => {
    const store = createLocalStorageSessionStore();
    failWrites = true;

    store.recordTest(makeTest(1));

    expect(store.recordTest(makeTest(2)).recentSessions).toHaveLength(2);
  });

  it('keeps other tabs tests when a save works again after failing', () => {
    const first = createLocalStorageSessionStore();
    const second = createLocalStorageSessionStore();
    first.recordTest(makeTest(1));
    failWrites = true;
    first.recordTest(makeTest(2));
    failWrites = false;
    second.recordTest(makeTest(3));

    const data = first.recordTest(makeTest(4));

    expect(data.recentSessions).toHaveLength(4);
    expect(data.cumulative.totalTests).toBe(4);
  });

  it('backs up a history whose test list is damaged', () => {
    const { cumulative } = createLocalStorageSessionStore().recordTest(makeTest(1));
    const damaged = JSON.stringify({ cumulative, recentSessions: { 0: makeTest(1) } });
    items.set(KEY, damaged);

    createLocalStorageSessionStore().recordTest(makeTest(2));

    expect(items.get(BACKUP_KEY)).toBe(damaged);
  });

  it('does not bring old data back after clearing', () => {
    items.set(OLD_KEY, JSON.stringify(oldData([makeTest(1)])));
    const store = createLocalStorageSessionStore();
    store.load();

    store.clear();

    expect(createLocalStorageSessionStore().load()).toBeNull();
  });
});
