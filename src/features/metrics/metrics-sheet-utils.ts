import type { MetricsDisplayModel } from '@/modules/metrics/types';

export function getMetricsSheetTitle(
  model: MetricsDisplayModel,
  options: { hasLiveMetrics: boolean },
): string {
  if (model.view.scope === 'live' || (!model.showingCumulative && options.hasLiveMetrics)) {
    return 'Test complete';
  }

  return 'Your stats';
}

export function getMetricsSheetActionLabel(model: MetricsDisplayModel): string {
  if (model.showingCumulative) {
    return 'Close';
  }

  return 'Restart';
}
