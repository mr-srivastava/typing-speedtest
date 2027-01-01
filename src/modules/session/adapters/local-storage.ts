import { logWarning } from '@/shared/lib/log';
import { readHistory, type ReadHistory } from '../read-history';
import { mergeTestRecord } from '../record-test';
import type { SessionStore } from '../session-store';
import type { EnhancedStoredData, TestSession } from '../types';

const HISTORY_KEY = 'octane-type-history';
/** Holds a copy of history text that could not be fully read. */
const BACKUP_KEY = 'octane-type-history-backup';
/** Read once to convert old history. Never written, so an older build still finds its data. */
const OLD_KEY = 'octane-type-last-session';

const nothing: ReadHistory = { data: null, lossy: false };

function getStorage(): Storage | null {
  return typeof window === 'undefined' || !window.localStorage ? null : localStorage;
}

function read(): ReadHistory {
  try {
    const storage = getStorage();
    const text = storage?.getItem(HISTORY_KEY) ?? storage?.getItem(OLD_KEY);
    return text ? readHistory(text) : nothing;
  } catch (error) {
    logWarning('Failed to read history from localStorage:', error);
    return nothing;
  }
}

/** Returns false when the history was not saved. */
function write(data: EnhancedStoredData | null): boolean {
  try {
    const storage = getStorage();
    if (!storage) return false;

    const current = storage.getItem(HISTORY_KEY);
    // If the backup fails this throws, and the unreadable text stays where it is.
    if (current !== null && readHistory(current).lossy) storage.setItem(BACKUP_KEY, current);

    storage.setItem(HISTORY_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    logWarning('Failed to save history to localStorage:', error);
    return false;
  }
}

export function createLocalStorageSessionStore(): SessionStore {
  let cache: EnhancedStoredData | null | undefined;
  /** Tests from failed saves, oldest first. */
  let unsaved: TestSession[] = [];

  return {
    load() {
      if (cache === undefined) {
        cache = read().data;
      }
      return cache;
    },

    recordTest(test) {
      // Reread so tests saved by another tab are kept, then add any this tab failed to save.
      const tests = [...unsaved, test];
      const updated = tests
        .slice(1)
        .reduce(mergeTestRecord, mergeTestRecord(read().data, tests[0]));
      cache = updated;
      unsaved = write(updated) ? [] : tests;
      return updated;
    },

    clear() {
      cache = null;
      unsaved = [];
      // Saved as `null` rather than removed, so the old key is not converted again.
      write(null);
    },
  };
}
