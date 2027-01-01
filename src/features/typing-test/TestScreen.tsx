'use client';
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { BarChartIcon } from '@radix-ui/react-icons';
import TestPanel from '@/features/typing-test/TestPanel';
import TestIntro from '@/features/home/TestIntro';
import MobileDesktopNotice from '@/features/home/MobileDesktopNotice';
import { AppShell } from '@/shared/layout/AppShell';
import { Button } from '@/shared/ui/button';
import {
  DEFAULT_TEST_CONFIG,
  type TestConfig,
  type TypingTestFinishedSnapshot,
} from '@/modules/typing-test';
import { useSession } from '@/modules/session/session-provider';
import { buildTestSession } from '@/modules/metrics/build-test-session';
import type { TestSession } from '@/modules/session/types';
import { layoutClasses } from '@/shared/layout/layout-utils';
import { cn } from '@/shared/lib/cn';
import { TypingTestProvider, useTypingTestActions, useTypingTestPhase } from './typing-test-react';

// Charts are not needed until there is a result to show.
const StatsPanel = dynamic(() => import('@/features/metrics/StatsPanel'), { ssr: false });
const TrendCards = dynamic(() => import('@/features/metrics/TrendCards'), { ssr: false });

interface TestScreenProps {
  defaultTimer?: number;
  className?: string;
}

const desktopMediaQuery = '(min-width: 768px)';

function subscribeToDesktopViewport(onStoreChange: () => void) {
  const mediaQuery = window.matchMedia(desktopMediaQuery);
  mediaQuery.addEventListener('change', onStoreChange);
  return () => mediaQuery.removeEventListener('change', onStoreChange);
}

function getDesktopViewportSnapshot() {
  return window.matchMedia(desktopMediaQuery).matches;
}

/** The server starts with the non-interactive state; the client promotes eligible viewports. */
function useDesktopViewport() {
  return useSyncExternalStore(subscribeToDesktopViewport, getDesktopViewportSnapshot, () => false);
}

interface DesktopTestScreenProps {
  config: TestConfig;
  onConfigChange: (config: TestConfig) => void;
  className: string;
  result: TestSession | null;
  onResultDismiss: () => void;
}

function DesktopTestScreen({
  config,
  onConfigChange,
  className,
  result,
  onResultDismiss,
}: DesktopTestScreenProps) {
  const { data, isReady, hasSession } = useSession();
  const { restart } = useTypingTestActions();
  const phase = useTypingTestPhase();
  const [isStatsOpen, setIsStatsOpen] = useState(false);

  const handleRestart = useCallback(() => {
    restart();
    onResultDismiss();
  }, [onResultDismiss, restart]);

  const closeStats = useCallback(() => setIsStatsOpen(false), []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (isStatsOpen) closeStats();
      else handleRestart();
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [closeStats, handleRestart, isStatsOpen]);

  const showStatsTrigger = isReady && hasSession;

  return (
    <AppShell
      className={className}
      headerActions={
        showStatsTrigger ? (
          <Button
            variant="outline"
            size="icon"
            onClick={() => setIsStatsOpen((open) => !open)}
            // Stats replace the typing area, so they wait until the running test ends.
            disabled={phase === 'active'}
            aria-pressed={isStatsOpen}
            aria-label={isStatsOpen ? 'Hide stats' : 'View stats'}
            className={cn(isStatsOpen && 'text-primary')}
          >
            <BarChartIcon className="h-4 w-4" />
          </Button>
        ) : null
      }
    >
      <div
        className={cn(
          layoutClasses.containerPadding,
          'flex flex-col items-center gap-6 pt-12 pb-16 sm:pt-16 md:pt-20',
        )}
      >
        <TestIntro />

        {isStatsOpen ? (
          <StatsPanel
            key="stats"
            result={null}
            data={data}
            onDismiss={closeStats}
            dismissLabel={result ? 'Back to result' : 'Back to test'}
          />
        ) : result ? (
          <StatsPanel
            key={result.testDate}
            result={result}
            data={data}
            onDismiss={handleRestart}
            dismissLabel="Restart"
          />
        ) : (
          <TestPanel
            config={config}
            onConfigChange={onConfigChange}
            onRestart={handleRestart}
            className="w-full max-w-5xl"
          />
        )}
      </div>
    </AppShell>
  );
}

function DesktopTypingTest({ defaultTimer = 60, className = '' }: TestScreenProps) {
  const { recordTest } = useSession();
  const [config, setConfig] = useState<TestConfig>(() => ({
    ...DEFAULT_TEST_CONFIG,
    timeSeconds: defaultTimer,
  }));
  const [result, setResult] = useState<TestSession | null>(null);

  const handleFinished = useCallback(
    (snapshot: TypingTestFinishedSnapshot) => {
      const test = buildTestSession(snapshot, config);
      setResult(test);
      recordTest(test);
    },
    [recordTest, config],
  );
  const dismissResult = useCallback(() => setResult(null), []);

  return (
    <TypingTestProvider config={config} onFinished={handleFinished}>
      <DesktopTestScreen
        config={config}
        onConfigChange={setConfig}
        className={className}
        result={result}
        onResultDismiss={dismissResult}
      />
    </TypingTestProvider>
  );
}

function MobileTestScreen({ className }: Pick<TestScreenProps, 'className'>) {
  const { data, isReady } = useSession();
  const tests = data?.recentSessions;

  return (
    <AppShell className={className}>
      <MobileDesktopNotice isReady={isReady}>
        {tests?.length ? <TrendCards tests={tests} className="flex flex-col gap-3" /> : null}
      </MobileDesktopNotice>
    </AppShell>
  );
}

const TestScreen: React.FC<TestScreenProps> = ({ defaultTimer = 60, className = '' }) => {
  const isDesktop = useDesktopViewport();

  return isDesktop ? (
    <DesktopTypingTest defaultTimer={defaultTimer} className={className} />
  ) : (
    <MobileTestScreen className={className} />
  );
};

export default TestScreen;
