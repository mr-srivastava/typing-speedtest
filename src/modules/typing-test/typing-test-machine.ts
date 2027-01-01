import { assign, fromPromise, setup } from 'xstate';

import type { TestConfig, TestTiming } from './config';
import { diffInputToEvents, type TypingEventLog } from './event-log';
import { deriveConsistency, deriveWpmSeries } from './replay';
import { buildTypingTestResult, type TypingTestResult, type TypingTestResultInput } from './result';
import { countWordAccuracyFromReferenceWords, isTestComplete, splitWords } from './typing-engine';

/** State captured when a test ends: the scoring input, plus the raw log and derived result. */
export type TypingTestFinishedSnapshot = TypingTestResultInput & {
  eventLog: TypingEventLog;
  result: TypingTestResult;
};

export type TypingTestEvent =
  | { type: 'input'; value: string }
  | { type: 'restart' }
  | { type: 'reconfigure'; config: TestConfig };

export type TypingTestContext = TestTiming & {
  config: TestConfig;
  /** Persists across reloads triggered by restart or reconfiguration. */
  getReferenceText: (config: TestConfig) => Promise<string>;
  referenceText: string;
  /** Pre-tokenized once when the reference text loads; never recomputed per keystroke. */
  referenceWords: string[];
  input: string;
  correctWordCount: number;
  totalWordCount: number;
  correctChars: number;
  typedChars: number;
  eventLog: TypingEventLog;
  testStartTime: number | null;
  snapshot: TypingTestFinishedSnapshot | null;
  loadError: string | null;
};

export interface TypingTestInput {
  testConfig: TestConfig;
  getReferenceText: (config: TestConfig) => Promise<string>;
}

function createInitialTiming(cfg: TestConfig): TestTiming {
  return cfg.mode === 'time'
    ? {
        mode: 'time',
        elapsedSeconds: 0,
        timerRemaining: cfg.timeSeconds,
        timerDuration: cfg.timeSeconds,
      }
    : { mode: 'words', elapsedSeconds: 0 };
}

function createLoadingContext(
  cfg: TestConfig,
  getReferenceText: (config: TestConfig) => Promise<string>,
): TypingTestContext {
  return {
    config: cfg,
    getReferenceText,
    ...createInitialTiming(cfg),
    referenceText: '',
    referenceWords: [],
    input: '',
    correctWordCount: 0,
    totalWordCount: 0,
    correctChars: 0,
    typedChars: 0,
    eventLog: [],
    testStartTime: null,
    snapshot: null,
    loadError: null,
  };
}

/** The timing fields at `now`. A timed test never runs past its duration. */
function readClock(context: TypingTestContext, now: number) {
  // Clamped in case the system clock is moved back during a test.
  const elapsedSeconds = Math.max(0, now - (context.testStartTime ?? now)) / 1000;
  if (context.mode === 'words') return { elapsedSeconds };
  const capped = Math.min(elapsedSeconds, context.timerDuration);
  return { elapsedSeconds: capped, timerRemaining: Math.ceil(context.timerDuration - capped) };
}

function isPastDeadline(context: TypingTestContext): boolean {
  return context.mode === 'time' && readClock(context, Date.now()).timerRemaining === 0;
}

/** Captures the final state and derived metrics. */
function buildSnapshot(context: TypingTestContext): TypingTestFinishedSnapshot {
  const ranOut = context.mode === 'time' && context.timerRemaining === 0;
  const wpmSeries = deriveWpmSeries(context.eventLog, ranOut ? context.timerDuration : undefined);
  const timing: TestTiming =
    context.mode === 'time'
      ? {
          mode: 'time',
          elapsedSeconds: context.elapsedSeconds,
          timerRemaining: context.timerRemaining,
          timerDuration: context.timerDuration,
        }
      : { mode: 'words', elapsedSeconds: context.elapsedSeconds };

  const snapshot: TypingTestResultInput & { eventLog: TypingEventLog } = {
    correctWordCount: context.correctWordCount,
    totalWordCount: context.totalWordCount,
    correctChars: context.correctChars,
    typedChars: context.typedChars,
    ...timing,
    eventLog: context.eventLog,
    wpmSeries,
    consistency: deriveConsistency(wpmSeries),
  };

  return { ...snapshot, result: buildTypingTestResult(snapshot) };
}

/** Checks whether input or time has ended the test. */
function isComplete(context: TypingTestContext): boolean {
  if (isTestComplete(context.referenceText, context.input)) {
    return true;
  }
  return context.mode === 'time' && context.timerRemaining === 0;
}

export const typingTestMachine = setup({
  types: {
    context: {} as TypingTestContext,
    events: {} as TypingTestEvent,
    input: {} as TypingTestInput,
  },
  actors: {
    loadReferenceText: fromPromise(
      async ({
        input,
      }: {
        input: { config: TestConfig; getReferenceText: TypingTestContext['getReferenceText'] };
      }) => await input.getReferenceText(input.config),
    ),
  },
  actions: {
    applyInput: assign(({ context, event }) => {
      if (event.type !== 'input') {
        return {};
      }
      const now = Date.now();
      const testStartTime = context.testStartTime ?? now;
      const newEvents = diffInputToEvents(
        context.input,
        event.value,
        context.referenceText,
        now - testStartTime,
      );

      // Update the count from the input delta instead of rescanning the text.
      let correctChars = context.correctChars;
      for (const logEvent of newEvents) {
        if (logEvent.type === 'char') {
          if (logEvent.correct) correctChars++;
        } else if (logEvent.wasCorrect) {
          correctChars--;
        }
      }
      correctChars = Math.max(0, correctChars);

      const { correct: correctWordCount, total: totalWordCount } =
        countWordAccuracyFromReferenceWords(context.referenceWords, event.value);

      return {
        ...readClock({ ...context, testStartTime }, now),
        testStartTime,
        input: event.value,
        eventLog: [...context.eventLog, ...newEvents],
        correctWordCount,
        totalWordCount,
        correctChars,
        typedChars: event.value.length,
      };
    }),
    updateClock: assign(({ context }) => readClock(context, Date.now())),
    finishTest: assign(({ context }) => ({ snapshot: buildSnapshot(context) })),
    resetForReload: assign(({ context, event }) => {
      const cfg = event.type === 'reconfigure' ? event.config : context.config;
      return createLoadingContext(cfg, context.getReferenceText);
    }),
  },
  guards: {
    isComplete: ({ context }) => isComplete(context),
    isPastDeadline: ({ context }) => isPastDeadline(context),
  },
  delays: {
    // Aimed at the next whole second since the first key, so late timers do not add up.
    nextSecond: ({ context }) => 1000 - ((Date.now() - (context.testStartTime ?? 0)) % 1000),
  },
}).createMachine({
  id: 'typingTest',
  context: ({ input }) => createLoadingContext(input.testConfig, input.getReferenceText),
  initial: 'loading',
  on: {
    restart: { target: '.loading', reenter: true, actions: 'resetForReload' },
    reconfigure: { target: '.loading', reenter: true, actions: 'resetForReload' },
  },
  states: {
    loading: {
      invoke: {
        src: 'loadReferenceText',
        input: ({ context }) => ({
          config: context.config,
          getReferenceText: context.getReferenceText,
        }),
        onDone: {
          target: 'idle',
          actions: assign(({ event }) => ({
            referenceText: event.output,
            referenceWords: splitWords(event.output),
          })),
        },
        onError: {
          target: 'error',
          actions: assign(({ event }) => ({ loadError: String(event.error) })),
        },
      },
    },
    error: {},
    idle: {
      on: {
        input: { target: 'active', actions: 'applyInput' },
      },
    },
    active: {
      on: {
        // A key that arrives after the deadline is dropped, and the test ends.
        input: [{ guard: 'isPastDeadline', actions: 'updateClock' }, { actions: 'applyInput' }],
      },
      after: {
        nextSecond: { target: 'active', reenter: true, actions: 'updateClock' },
      },
      always: {
        guard: 'isComplete',
        target: 'finished',
        actions: 'finishTest',
      },
    },
    finished: {},
  },
});
