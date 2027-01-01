'use client';

import { useEffect, useMemo, useState } from 'react';
import { Area } from '@/shared/ui/charts/area';
import { AreaChart } from '@/shared/ui/charts/area-chart';
import { useChart, useChartHover } from '@/shared/ui/charts/chart-context';
import type { Score } from '@/modules/metrics/scores';
import { cn } from '@/shared/lib/cn';

const scoreStyles: Record<Score, { text: string; color: string }> = {
  good: { text: 'text-good', color: 'hsl(var(--good))' },
  fair: { text: 'text-fair', color: 'hsl(var(--fair))' },
  low: { text: 'text-low', color: 'hsl(var(--low))' },
  neutral: { text: 'text-foreground', color: 'hsl(var(--muted-foreground))' },
};

export interface MetricPoint {
  value: number;
  /** Shown in the card's corner while this point is hovered. */
  label: string;
}

/** Marks the hovered point (or the last one) and reports which one is hovered. */
function ActivePoint({
  color,
  onHover,
}: {
  color: string;
  onHover: (index: number | null) => void;
}) {
  const { data, xScale, yScale, xAccessor } = useChart();
  const { tooltipData } = useChartHover();
  const index = tooltipData?.index ?? null;

  useEffect(() => onHover(index), [index, onHover]);

  const point = data[index ?? data.length - 1];
  if (!point) return null;

  return (
    <circle
      cx={xScale(xAccessor(point))}
      cy={yScale(point.value as number)}
      r={4}
      fill={color}
      stroke="hsl(var(--popover))"
      strokeWidth={2}
    />
  );
}

interface MetricCardProps {
  name: string;
  value: number;
  unit?: string;
  /** Corner text when nothing is hovered, e.g. "60s" or "latest of 12 tests". */
  corner: string;
  score: Score;
  average?: number;
  points: MetricPoint[];
  /** The chart spans at least this many units, so small changes do not look dramatic. */
  minSpan?: number;
  emptyMessage: string;
  className?: string;
}

export default function MetricCard({
  name,
  value,
  unit = '',
  corner,
  score,
  average,
  points,
  minSpan = 0,
  emptyMessage,
  className,
}: MetricCardProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const { text, color } = scoreStyles[score];
  const active = hovered === null ? undefined : points[hovered];
  const change = average === undefined ? undefined : value - average;

  const data = useMemo(() => {
    const values = points.map((point) => point.value);
    const max = Math.max(...values);
    const min = Math.min(...values, max - minSpan);
    // The chart starts at zero, so plot each value above a floor just under the lowest one.
    const floor = Math.max(0, min - Math.max(1, (max - min) * 0.2));
    return points.map((point, index) => ({
      // The chart's x axis is a date; only the order of the points matters here.
      date: new Date(index * 1000),
      value: point.value - floor,
    }));
  }, [points, minSpan]);

  return (
    <section
      className={cn('flex min-w-0 flex-col gap-1 rounded-lg bg-popover px-4.5 py-4', className)}
      aria-label={name}
    >
      <div className="flex justify-between gap-2 text-sm text-muted-foreground">
        <span>{name}</span>
        <span className="tabular-nums">{active?.label ?? corner}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className={cn('typing-face text-5xl leading-14 font-semibold tabular-nums', text)}>
          {active?.value ?? value}
          {unit}
        </span>
        {!active && change !== undefined ? (
          <span className="text-[13px] text-muted-foreground">
            {change === 0 ? 'same as' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)} vs`} your
            average
          </span>
        ) : null}
      </div>
      {points.length > 1 ? (
        <div aria-hidden onPointerLeave={() => setHovered(null)}>
          <AreaChart
            data={data}
            aspectRatio="auto"
            style={{ height: 96, touchAction: 'pan-y' }}
            // The plotted values are shifted, so the chart's own table would misreport them.
            accessibility={false}
            className="[&_g]:touch-pan-y!"
            margin={{ top: 8, right: 6, bottom: 0, left: 6 }}
            animationDuration={600}
          >
            <Area
              dataKey="value"
              fill={color}
              stroke={color}
              fillOpacity={0.3}
              showHighlight={false}
            />
            <ActivePoint color={color} onHover={setHovered} />
          </AreaChart>
        </div>
      ) : (
        <div className="flex h-24 items-center justify-center border-b border-dashed border-border text-[13px] text-muted-foreground">
          {emptyMessage}
        </div>
      )}
    </section>
  );
}
