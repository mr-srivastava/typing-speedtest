import type { TestSession } from './types';

/** Ten minutes of per-second points. Longer tests share points, so history stays small. */
const MAX_CHART_POINTS = 600;

function groups<T>(points: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(points.length / size) }, (_, index) =>
    points.slice(index * size, (index + 1) * size),
  );
}

const sum = <T>(points: T[], value: (point: T) => number) =>
  points.reduce((total, point) => total + value(point), 0);

/** Merges neighbouring seconds of both chart series. Each merged point keeps its last second. */
export function capChartPoints(session: TestSession): TestSession {
  const size = Math.ceil(session.wpmSeries.length / MAX_CHART_POINTS);
  if (size <= 1) return session;

  return {
    ...session,
    wpmSeries: groups(session.wpmSeries, size).map((group) => ({
      second: group[group.length - 1].second,
      wpm: Math.round(sum(group, (point) => point.wpm) / group.length),
      rawWpm: Math.round(sum(group, (point) => point.rawWpm) / group.length),
    })),
    insights: {
      ...session.insights,
      pace: groups(session.insights.pace, size).map((group) => ({
        second: group[group.length - 1].second,
        typedChars: sum(group, (point) => point.typedChars),
        correctChars: sum(group, (point) => point.correctChars),
      })),
    },
  };
}
