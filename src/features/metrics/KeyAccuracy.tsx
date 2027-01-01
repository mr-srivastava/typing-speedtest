'use client';

import { useState } from 'react';
import { mistakeLabel, scoreAccuracy, type Score } from '@/modules/metrics/scores';
import type { KeyTelemetry } from '@/modules/session/types';
import { cn } from '@/shared/lib/cn';

const MIN_PRESSES = 5;
const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const rowOffsets = ['', 'pl-6 lg:pl-8', 'pl-12 lg:pl-16'];

const keyStyles: Record<Score, string> = {
  good: 'border-good bg-linear-to-b from-good/28 to-good/4',
  fair: 'border-fair bg-linear-to-b from-fair/28 to-fair/4',
  low: 'border-low bg-linear-to-b from-low/28 to-low/4',
  neutral: 'border-muted-foreground',
};
const textStyles: Record<Score, string> = {
  good: 'text-good',
  fair: 'text-fair',
  low: 'text-low',
  neutral: 'text-foreground',
};
const unusedKey = 'border-dashed border-border text-muted-foreground';
const swatch = 'size-3.5 rounded-[4px] border';

interface KeyAccuracyProps {
  /** Keyed by the key that should have been pressed. */
  telemetry: Record<string, KeyTelemetry>;
  /** The user's average accuracy; undefined while there is not enough history. */
  average?: number;
}

export default function KeyAccuracy({ telemetry, average }: KeyAccuracyProps) {
  const accuracyOf = (letter: string) => {
    const { correct = 0, attempts: total = 0 } = telemetry[letter] ?? {};
    const percent = total > 0 ? Math.round((correct / total) * 100) : undefined;
    const score =
      percent === undefined || total < MIN_PRESSES ? null : scoreAccuracy(percent, average);
    return { correct, total, percent, score };
  };

  const weakest = () =>
    Object.keys(telemetry)
      .filter((letter) => telemetry[letter].attempts >= MIN_PRESSES)
      .sort((a, b) => (accuracyOf(a).percent ?? 100) - (accuracyOf(b).percent ?? 100))[0] ?? null;

  const [selected, setSelected] = useState<string | null>(weakest);
  const detail = selected ? accuracyOf(selected) : null;
  const mistake = selected ? telemetry[selected]?.errorPairs[0] : undefined;

  return (
    <section
      className="flex flex-col gap-4 rounded-lg bg-popover px-4.5 py-4"
      aria-label="Accuracy by key"
    >
      <div className="flex justify-between text-sm text-muted-foreground">
        <span>accuracy by key</span>
        <span>this test</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-4">
        <div className="flex flex-col gap-2">
          {rows.map((row, rowIndex) => (
            <div key={row} className={cn('flex gap-2', rowOffsets[rowIndex])}>
              {[...row].map((letter) => {
                const { score, correct, total } = accuracyOf(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => setSelected(letter)}
                    aria-pressed={selected === letter}
                    aria-label={`${letter.toUpperCase()}: ${correct} of ${total} correct`}
                    className={cn(
                      'typing-face grid h-12 w-11 cursor-pointer place-items-center rounded-md border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:w-14',
                      score ? keyStyles[score] : unusedKey,
                      selected === letter && 'border-2',
                    )}
                  >
                    {letter.toUpperCase()}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex w-70 flex-col gap-1 text-sm text-muted-foreground" aria-live="polite">
          {selected && detail ? (
            <>
              <span>{selected.toUpperCase()} key</span>
              <span
                className={cn(
                  'typing-face text-5xl leading-14 font-semibold tabular-nums',
                  textStyles[detail.score ?? 'neutral'],
                )}
              >
                {detail.percent === undefined ? '—' : `${detail.percent}%`}
              </span>
              <span>
                {detail.correct} of {detail.total} correct
              </span>
              {mistake ? (
                <span>
                  most often {mistakeLabel(mistake.typed, mistake.expected)} ({mistake.count})
                </span>
              ) : null}
            </>
          ) : (
            <span>Select a key to see its accuracy</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
        {(average === undefined
          ? [[keyStyles.neutral, 'scored after 3 earlier tests']]
          : [
              [keyStyles.good, `your average (${average}%) or better`],
              [keyStyles.fair, 'up to 3 points below'],
              [keyStyles.low, 'more than 3 points below'],
            ]
        )
          .concat([[unusedKey, `fewer than ${MIN_PRESSES} presses`]])
          .map(([style, label]) => (
            <span key={label} className="flex items-center gap-2">
              <span className={cn(swatch, style)} aria-hidden />
              {label}
            </span>
          ))}
      </div>
    </section>
  );
}
