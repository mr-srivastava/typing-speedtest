'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  createTypingTest,
  getReferenceText,
  type TestConfig,
  type TypingTest,
  type TypingTestFinishedSnapshot,
  type TypingTestState,
} from '@/modules/typing-test';

const TypingTestContext = createContext<TypingTest | null>(null);

export interface TypingTestProviderProps {
  /** Later changes go through `reconfigure`; the typing test holds the settings. */
  initialConfig: TestConfig;
  onFinished?: (snapshot: TypingTestFinishedSnapshot) => void;
  getReferenceText?: (config: TestConfig) => Promise<string>;
  children: React.ReactNode;
}

/** Optional React integration for the framework-neutral typing-test SDK. */
export function TypingTestProvider({
  initialConfig,
  onFinished,
  getReferenceText: loadReferenceText = getReferenceText,
  children,
}: TypingTestProviderProps) {
  const [test] = useState(() =>
    createTypingTest({
      testConfig: initialConfig,
      getReferenceText: loadReferenceText,
      autoStart: false,
    }),
  );
  const onFinishedRef = useRef(onFinished);
  const reportedSnapshot = useRef<TypingTestFinishedSnapshot | null>(null);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  // Starting the actor kicks off reference-text generation, which is randomized — deferring it to
  // an effect guarantees it only ever runs client-side, after hydration, so server and client can
  // never render different (random) text and diverge on hydration.
  useEffect(() => {
    test.start();
    // A running test keeps its own clock, so end it when the provider goes away.
    return () => {
      if (test.getState().phase === 'active') test.dispatch({ type: 'restart' });
    };
  }, [test]);

  // Subscribing here, not reading state, keeps the provider from re-rendering on every keystroke.
  useEffect(() => {
    const unsubscribe = test.subscribe(() => {
      const { phase, snapshot } = test.getState();
      if (phase !== 'finished' || !snapshot || reportedSnapshot.current === snapshot) return;
      reportedSnapshot.current = snapshot;
      onFinishedRef.current?.(snapshot);
    });
    return () => {
      unsubscribe();
    };
  }, [test]);

  return <TypingTestContext.Provider value={test}>{children}</TypingTestContext.Provider>;
}

function useTypingTest(): TypingTest {
  const test = useContext(TypingTestContext);
  if (!test) throw new Error('Typing-test hooks must be used within TypingTestProvider.');
  return test;
}

/** Subscribes only where current SDK state is needed. */
export function useTypingTestState(): TypingTestState {
  const test = useTypingTest();
  return useSyncExternalStore(test.subscribe, test.getState, test.getState);
}

/** Re-renders only when the phase changes, not on every keystroke. */
export function useTypingTestPhase(): TypingTestState['phase'] {
  const test = useTypingTest();
  const getPhase = useCallback(() => test.getState().phase, [test]);
  return useSyncExternalStore(test.subscribe, getPhase, getPhase);
}

export function useTypingTestActions() {
  const test = useTypingTest();

  const setInput = useCallback((value: string) => test.dispatch({ type: 'input', value }), [test]);
  const restart = useCallback(() => test.dispatch({ type: 'restart' }), [test]);

  const reconfigure = useCallback(
    (config: TestConfig) => test.dispatch({ type: 'reconfigure', config }),
    [test],
  );

  return useMemo(() => ({ setInput, restart, reconfigure }), [reconfigure, restart, setInput]);
}
