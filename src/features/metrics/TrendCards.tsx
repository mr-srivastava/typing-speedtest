'use client';

import { useMemo } from 'react';
import MetricCard from '@/features/metrics/MetricCard';
import { averagesOf, characterAccuracy, scoreAccuracy, scoreWpm } from '@/modules/metrics/scores';
import type { TestSession } from '@/modules/session/types';

const ACCURACY_MIN_SPAN = 10;

/** WPM and accuracy across many tests: the latest value against the average of earlier ones. */
export default function TrendCards({
  tests,
  className,
}: {
  /** Newest first, as stored. Must not be empty. */
  tests: TestSession[];
  className?: string;
}) {
  const { latest, average, wpm, accuracy } = useMemo(() => {
    const ordered = tests.toReversed();
    const label = (test: TestSession) =>
      new Date(test.testDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return {
      latest: tests[0],
      average: averagesOf(tests.slice(1)),
      wpm: ordered.map((test) => ({ value: test.wpm, label: label(test) })),
      accuracy: ordered.map((test) => ({ value: characterAccuracy(test), label: label(test) })),
    };
  }, [tests]);

  const corner = tests.length === 1 ? '1 test' : `latest of ${tests.length} tests`;
  const emptyMessage = 'Take another test to see a trend';

  return (
    <div className={className}>
      <MetricCard
        name="wpm"
        value={latest.wpm}
        corner={corner}
        score={scoreWpm(latest.wpm, average?.wpm)}
        average={average?.wpm}
        points={wpm}
        emptyMessage={emptyMessage}
        className="flex-1"
      />
      <MetricCard
        name="accuracy"
        value={characterAccuracy(latest)}
        unit="%"
        corner={corner}
        score={scoreAccuracy(characterAccuracy(latest), average?.accuracy)}
        average={average?.accuracy}
        points={accuracy}
        minSpan={ACCURACY_MIN_SPAN}
        emptyMessage={emptyMessage}
        className="flex-1"
      />
    </div>
  );
}
