'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Cross2Icon } from '@radix-ui/react-icons';
import MetricsDisplay from '@/features/metrics/MetricsDisplay';
import {
  getMetricsSheetActionLabel,
  getMetricsSheetTitle,
} from '@/features/metrics/metrics-sheet-utils';
import {
  getFormattedMetricsData,
  toOverallMetricsData,
} from '@/features/metrics/metrics-display-utils';
import { resolveMetricsDisplay } from '@/modules/metrics/resolve-display';
import type { LiveTestMetrics, MetricsPreference } from '@/modules/metrics/types';
import type { EnhancedStoredData } from '@/modules/session/types';
import { Button } from '@/shared/ui/button';
import MetricGroup from '@/shared/ui/MetricGroup';
import { motion as motionTokens, width } from '@/shared/lib/tokens';
import { cn } from '@/shared/lib/cn';

interface ViewToggleProps {
  showCumulative: boolean;
  onToggle: (showCumulative: boolean) => void;
  totalTests: number;
}

function ViewToggle({ showCumulative, onToggle, totalTests }: ViewToggleProps) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onToggle(false)}
        aria-pressed={!showCumulative}
        className={cn(
          'font-normal hover:bg-transparent',
          !showCumulative
            ? 'font-semibold text-primary hover:text-primary'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        This test
      </Button>

      <span className="mx-2 h-4 w-px bg-border" aria-hidden />

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onToggle(true)}
        aria-pressed={showCumulative}
        className={cn(
          'font-normal hover:bg-transparent',
          showCumulative
            ? 'font-semibold text-primary hover:text-primary'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        All tests ({totalTests})
      </Button>
    </div>
  );
}

type MetricsSheetProps = {
  open: boolean;
  onClose: () => void;
  sessionData: EnhancedStoredData | null;
  className?: string;
} & (
  | {
      /** Opened right after a test finishes: shows the result with a restart action. */
      liveMetrics: LiveTestMetrics;
      onRestart: () => void;
    }
  | {
      /** Opened from the header "view stats" trigger: locked to cumulative stats, no restart. */
      liveMetrics?: undefined;
      onRestart?: undefined;
    }
);

/**
 * Full-screen sheet sliding in from the right. Shows the just-finished test (with a toggle to
 * cumulative stats) when `liveMetrics`/`onRestart` are given, or locked cumulative stats otherwise.
 */
const MetricsSheet: React.FC<MetricsSheetProps> = ({
  open,
  onClose,
  sessionData,
  liveMetrics,
  onRestart,
  className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const restartButtonRef = useRef<HTMLButtonElement | null>(null);
  const [preference, setPreference] = useState<MetricsPreference>('auto');
  const hasLiveMetrics = Boolean(liveMetrics);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : 'auto';
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const getFocusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    panelRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Enter' && event.target === panelRef.current) {
        event.preventDefault();
        restartButtonRef.current?.click();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusable();
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      const onPanel = document.activeElement === panelRef.current;
      if (event.shiftKey && (onPanel || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  const model = useMemo(
    () =>
      resolveMetricsDisplay({
        live: liveMetrics,
        session: sessionData,
        preference: hasLiveMetrics ? preference : 'cumulative',
        locked: !hasLiveMetrics,
      }),
    [liveMetrics, sessionData, preference, hasLiveMetrics],
  );

  const title = hasLiveMetrics ? getMetricsSheetTitle(model, { hasLiveMetrics }) : 'Your stats';
  const subtitle = hasLiveMetrics
    ? title === 'Test complete'
      ? `${model.wpm} WPM · ${model.characterAccuracy}% accuracy`
      : model.statsTitle
    : null;
  const glanceMetrics =
    !hasLiveMetrics && sessionData
      ? getFormattedMetricsData(toOverallMetricsData(sessionData.cumulative)).detailMetrics
      : null;
  const actionLabel = hasLiveMetrics ? getMetricsSheetActionLabel(model) : null;
  const isRestartAction = actionLabel === 'Restart';

  const closedX = reduceMotion ? '0%' : '100%';

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          ref={panelRef}
          key="metrics-sheet"
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          aria-label={hasLiveMetrics ? 'Test results' : 'Your stats'}
          initial={{ opacity: reduceMotion ? 0 : 1, transform: `translateX(${closedX})` }}
          animate={{ opacity: 1, transform: 'translateX(0%)' }}
          exit={{ opacity: reduceMotion ? 0 : 1, transform: `translateX(${closedX})` }}
          transition={{
            duration: reduceMotion ? 0.15 : motionTokens.durationModal,
            ease: reduceMotion ? motionTokens.easeOut : [0.4, 0, 0.2, 1],
          }}
          className={cn(
            'fixed inset-0 z-30 flex h-dvh w-screen flex-col bg-card focus:outline-none',
            className,
          )}
        >
          <div className="flex w-full flex-1 flex-col overflow-y-auto p-4 sm:p-6">
            <div
              className={cn(
                'mx-auto flex w-full flex-col',
                hasLiveMetrics ? width.panel : 'max-w-4xl',
              )}
            >
              <div className="mb-4 flex items-start justify-between gap-4 sm:mb-5">
                <div className="min-w-0">
                  <h2
                    className={cn(
                      'mt-1 font-semibold leading-tight tracking-tight',
                      hasLiveMetrics ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
                    )}
                  >
                    {title}
                  </h2>
                  {subtitle ? (
                    <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
                  ) : null}
                  {glanceMetrics ? (
                    <MetricGroup
                      metrics={glanceMetrics}
                      className="mt-2 flex-wrap text-sm text-muted-foreground"
                    />
                  ) : null}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  aria-label="Close"
                  className="shrink-0"
                >
                  <Cross2Icon className="h-4 w-4" />
                </Button>
              </div>

              {model.canToggle ? (
                <div className="mb-8 flex justify-center">
                  <ViewToggle
                    showCumulative={model.showingCumulative}
                    onToggle={(showCumulative) =>
                      setPreference(showCumulative ? 'cumulative' : 'live')
                    }
                    totalTests={model.totalTests}
                  />
                </div>
              ) : null}

              <MetricsDisplay model={model} compact={hasLiveMetrics} />
            </div>
          </div>

          {onRestart && actionLabel ? (
            <div className="shrink-0 p-4 sm:px-6">
              <div className={cn('mx-auto flex w-full justify-end gap-3', width.panel)}>
                {isRestartAction ? (
                  <p className="mr-auto self-center text-xs text-muted-foreground">
                    Press Enter to restart
                  </p>
                ) : null}
                {isRestartAction ? (
                  <Button variant="ghost" onClick={onClose}>
                    Close
                  </Button>
                ) : null}
                <Button
                  ref={isRestartAction ? restartButtonRef : undefined}
                  onClick={isRestartAction ? onRestart : onClose}
                  className="min-w-28"
                >
                  {actionLabel}
                </Button>
              </div>
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

export default MetricsSheet;
