'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ResetIcon } from '@radix-ui/react-icons';
import KeyAccuracy from '@/features/metrics/KeyAccuracy';
import MetricCard from '@/features/metrics/MetricCard';
import TrendCards from '@/features/metrics/TrendCards';
import { deriveCoachingInsight } from '@/modules/metrics/coaching';
import {
  accuracyBySecond,
  averagesOf,
  characterAccuracy,
  commonMistakes,
  comparableTests,
  scoreAccuracy,
  scoreWpm,
  summarizeTests,
} from '@/modules/metrics/scores';
import type { EnhancedStoredData, TestSession } from '@/modules/session/types';
import { Button } from '@/shared/ui/button';
import { EmptyCardRack } from '@/shared/ui/illustrations';
import { cn } from '@/shared/lib/cn';
import { formatDateRange, formatTimeSpent } from '@/shared/lib/format';

type Filter = 'all' | 'time' | 'words' | 'punctuation' | 'numbers';
const filters: Filter[] = ['all', 'time', 'words', 'punctuation', 'numbers'];

function matchesFilter(test: TestSession, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'time' || filter === 'words') return test.config.mode === filter;
  return filter === 'punctuation' ? test.config.punctuationEnabled : test.config.numbersEnabled;
}

const cardRow = 'flex flex-col gap-4 md:flex-row';

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'cursor-pointer border-b-2 px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-ring',
        active
          ? 'border-primary font-semibold text-foreground'
          : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function Figures({ tests }: { tests: TestSession[] }) {
  const summary = summarizeTests(tests);
  const figures = [
    ['raw wpm', `${summary.rawWpm}`],
    ['whole words', `${summary.wordAccuracy}%`],
    ['mistakes cost', `${summary.mistakeCost} wpm`],
    ['pace stability', `${summary.consistency}%`],
  ];

  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-2 text-sm text-muted-foreground">
      {figures.map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-1.5">
          <dt>{label}</dt>
          <dd className="typing-face text-base text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ThisTest({ test, recent }: { test: TestSession; recent: TestSession[] }) {
  const [showKeys, setShowKeys] = useState(false);
  const { average, wpm, accuracy } = useMemo(
    () => ({
      average: averagesOf(comparableTests(test, recent)),
      wpm: test.wpmSeries.map((point) => ({ value: point.wpm, label: `${point.second}s` })),
      accuracy: accuracyBySecond(test).map((point) => ({
        value: point.accuracy,
        label: `${point.second}s`,
      })),
    }),
    [test, recent],
  );
  const coaching = deriveCoachingInsight(test);
  const duration = `${Math.round(test.testDuration)}s`;
  const emptyMessage = 'Too short to chart';

  return (
    <>
      <div className={cardRow}>
        <MetricCard
          name="wpm"
          value={test.wpm}
          corner={duration}
          score={scoreWpm(test.wpm, average?.wpm)}
          average={average?.wpm}
          points={wpm}
          emptyMessage={emptyMessage}
          className="flex-1"
        />
        <MetricCard
          name="accuracy"
          value={characterAccuracy(test)}
          unit="%"
          corner={duration}
          score={scoreAccuracy(characterAccuracy(test), average?.accuracy)}
          average={average?.accuracy}
          points={accuracy}
          minSpan={10}
          emptyMessage={emptyMessage}
          className="flex-1"
        />
      </div>
      <Figures tests={[test]} />
      <p className="text-sm text-muted-foreground">
        next focus <b className="mx-2 font-semibold text-foreground">{coaching.title}</b>
        {coaching.detail}
      </p>
      <button
        type="button"
        onClick={() => setShowKeys((open) => !open)}
        aria-expanded={showKeys}
        className="cursor-pointer self-start text-xs text-muted-foreground hover:text-foreground"
      >
        {showKeys ? '▾' : '▸'} accuracy by key
      </button>
      {showKeys ? <KeyAccuracy telemetry={test.insights.keys} average={average?.accuracy} /> : null}
    </>
  );
}

function AllTests({ data }: { data: EnhancedStoredData }) {
  const [filter, setFilter] = useState<Filter>('all');
  const tests = useMemo(
    () => data.recentSessions.filter((test) => matchesFilter(test, filter)),
    [data.recentSessions, filter],
  );
  const mistakes = commonMistakes(tests);
  const { totalTests, totalTimeSpent, firstTestDate } = data.cumulative;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {totalTests} test{totalTests === 1 ? '' : 's'} · {formatTimeSpent(totalTimeSpent)}{' '}
          practiced · {formatDateRange(firstTestDate)}
          {totalTests > data.recentSessions.length
            ? ` · showing the last ${data.recentSessions.length}`
            : ''}
        </p>
        <div className="flex flex-wrap" role="group" aria-label="Filter tests">
          {filters.map((item) => (
            <Tab key={item} active={filter === item} onClick={() => setFilter(item)}>
              {item}
            </Tab>
          ))}
        </div>
      </div>
      {tests.length === 0 ? (
        <div className="flex flex-col items-center gap-4 pt-2">
          <EmptyCardRack className="w-60" />
          <p className="text-sm text-muted-foreground">No tests match this filter yet</p>
        </div>
      ) : (
        <>
          <TrendCards key={filter} tests={tests} className={cardRow} />
          <Figures tests={tests} />
          {mistakes.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              common mistakes:{' '}
              {mistakes.map(({ label, count }) => `${label} (${count})`).join(' · ')}
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

interface StatsPanelProps {
  /** The test that just finished; absent when stats are opened from the header. */
  result: TestSession | null;
  data: EnhancedStoredData | null;
  /** Restarts after a test, or goes back when stats were opened from the header. */
  onDismiss: () => void;
  dismissLabel: string;
}

export default function StatsPanel({ result, data, onDismiss, dismissLabel }: StatsPanelProps) {
  const [tab, setTab] = useState<'this' | 'all'>('this');
  const panelRef = useRef<HTMLElement>(null);
  const hasTabs = Boolean(result && data && data.cumulative.totalTests >= 2);
  const showAll = !result || (hasTabs && tab === 'all');

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label={result ? 'Test results' : 'Your stats'}
      className="flex w-full max-w-5xl flex-col gap-1 focus:outline-none"
    >
      <div className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center px-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDismiss}
          className="gap-1.5 justify-self-start font-normal text-muted-foreground hover:text-foreground"
        >
          <ResetIcon className="h-4 w-4" />
          {dismissLabel}
          <kbd className="rounded-sm bg-muted px-1.5 py-0.5 font-sans text-[10px]">esc</kbd>
        </Button>
        {hasTabs ? (
          <div className="flex gap-2">
            <Tab active={tab === 'this'} onClick={() => setTab('this')}>
              this test
            </Tab>
            <Tab active={tab === 'all'} onClick={() => setTab('all')}>
              all tests ({data?.cumulative.totalTests})
            </Tab>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{result ? 'test complete' : 'your stats'}</p>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-6 px-1">
        {showAll ? (
          data ? (
            <AllTests data={data} />
          ) : null
        ) : result ? (
          <ThisTest test={result} recent={data?.recentSessions ?? []} />
        ) : null}
      </div>
    </section>
  );
}
