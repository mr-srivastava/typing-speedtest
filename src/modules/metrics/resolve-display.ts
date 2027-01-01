import type { EnhancedStoredData } from '@/modules/session/types';
import type { LetterMetrics } from '@/modules/typing-test';
import type { LiveTestMetrics, MetricsDisplayModel, MetricsPreference, MetricsView } from './types';
import { formatTimeSpent } from '@/shared/lib/format';
import { deriveBaseline, deriveCoachingInsight } from './coaching';

const EMPTY_LIVE: LiveTestMetrics = {
  correctWordCount: 0,
  totalWordCount: 0,
  correctChars: 0,
  typedChars: 0,
  mode: 'time',
  timerRemaining: 0,
  timerDuration: 60,
  letterAccuracy: {},
  wpm: 0,
  rawWpm: 0,
  accuracy: 0,
};

function resolveView(
  preference: MetricsPreference,
  canToggle: boolean,
  locked: boolean,
): MetricsView {
  const scope = preference === 'cumulative' ? 'cumulative' : 'live';
  return canToggle && !locked ? { scope: 'toggle', initial: scope } : { scope };
}

function generateStatsTitle(
  session: EnhancedStoredData | null,
  showingCumulative: boolean,
): string | null {
  if (showingCumulative && session) {
    const { totalTests, totalTimeSpent } = session.cumulative;
    return `${totalTests} tests • ${formatTimeSpent(totalTimeSpent)} practiced`;
  }
  return null;
}

function resolveLetterAccuracy(
  live: LiveTestMetrics,
  session: EnhancedStoredData | null,
  showingCumulative: boolean,
): Record<string, LetterMetrics> {
  if (showingCumulative && session?.cumulative.letterStats) {
    const hasData = Object.values(session.cumulative.letterStats).some(
      (metrics) => metrics.total > 0,
    );
    if (hasData) {
      return session.cumulative.letterStats;
    }
  }
  return live.letterAccuracy;
}

export function resolveMetricsDisplay(input: {
  live?: LiveTestMetrics;
  session: EnhancedStoredData | null;
  preference?: MetricsPreference;
  /** When true, preference becomes a fixed scope (no toggle UI). */
  locked?: boolean;
}): MetricsDisplayModel {
  const live = input.live ?? EMPTY_LIVE;
  const preference = input.preference ?? 'auto';
  const locked = input.locked ?? false;
  const session = input.session;
  const canToggle = Boolean(session && session.cumulative.totalTests >= 2);
  const view = resolveView(preference, canToggle, locked);
  const showingCumulative = preference === 'cumulative';

  const cumulative = showingCumulative ? session?.cumulative : undefined;
  const wpm = cumulative ? cumulative.weightedWPM : live.wpm;
  const rawWpm = cumulative ? cumulative.weightedRawWPM : live.rawWpm;
  const accuracy = cumulative ? cumulative.weightedAccuracy : live.accuracy;
  const consistency = showingCumulative
    ? session?.cumulative.weightedConsistency
    : live.consistency;
  const activeSession = showingCumulative ? undefined : session?.lastSession;
  const exact = session?.cumulative.exact;
  const characterAccuracy = showingCumulative
    ? exact && exact.totalTypedChars > 0
      ? Math.round((exact.totalCorrectChars / exact.totalTypedChars) * 100)
      : accuracy
    : live.typedChars > 0
      ? Math.round((live.correctChars / live.typedChars) * 100)
      : 0;
  const wordAccuracy = showingCumulative
    ? exact && exact.exactCompletedWords > 0
      ? Math.round((exact.exactCorrectWords / exact.exactCompletedWords) * 100)
      : accuracy
    : live.accuracy;

  return {
    wpm,
    rawWpm,
    accuracy,
    characterAccuracy,
    wordAccuracy,
    letterAccuracy: resolveLetterAccuracy(live, session, showingCumulative),
    statsTitle: generateStatsTitle(session, showingCumulative),
    view,
    canToggle: view.scope === 'toggle',
    showingCumulative,
    totalTests: session?.cumulative.totalTests ?? 0,
    consistency,
    // A WPM-over-time history only makes sense for one finished test, not an aggregate.
    wpmSeries: showingCumulative ? undefined : live.wpmSeries,
    baselineWpm: activeSession
      ? deriveBaseline(activeSession, session?.recentSessions ?? [])
      : undefined,
    coaching: activeSession ? deriveCoachingInsight(activeSession) : undefined,
    mistakeCost: Math.max(0, rawWpm - wpm),
    paceBuckets: activeSession?.insights.pace,
    keyTelemetry: activeSession?.insights.keys,
    correctionClusters: activeSession?.insights.correctionClusters,
    recentSessions: session?.recentSessions ?? [],
  };
}
