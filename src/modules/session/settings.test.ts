import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TEST_CONFIG, type TestConfig } from '@/modules/typing-test';
import { loadSettings, saveSettings } from './settings';

const KEY = 'octane-type-settings';

function stubStorage(initial?: string) {
  const items = new Map(initial === undefined ? [] : [[KEY, initial]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  });
  return items;
}

const chosen: TestConfig = {
  ...DEFAULT_TEST_CONFIG,
  mode: 'words',
  wordCount: 50,
  punctuationEnabled: true,
};

describe('remembered test settings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns what was saved', () => {
    stubStorage();
    saveSettings(chosen);

    expect(loadSettings(DEFAULT_TEST_CONFIG)).toEqual(chosen);
  });

  it.each([
    ['nothing', undefined],
    ['text that is not JSON', '{'],
    ['a length that is not offered', JSON.stringify({ ...chosen, wordCount: 7 })],
    ['an unknown language', JSON.stringify({ ...chosen, language: 'elvish' })],
  ])('falls back to the defaults for %s', (_, saved) => {
    stubStorage(saved);

    expect(loadSettings(DEFAULT_TEST_CONFIG)).toEqual(DEFAULT_TEST_CONFIG);
  });

  it('carries on when the browser refuses storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    });

    expect(() => saveSettings(chosen)).not.toThrow();
    expect(loadSettings(DEFAULT_TEST_CONFIG)).toEqual(DEFAULT_TEST_CONFIG);
  });
});
