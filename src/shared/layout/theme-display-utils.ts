export const getAccuracyColorClass = (isCorrect: boolean): string => {
  return isCorrect
    ? 'text-foreground'
    : 'text-low bg-low/10 underline decoration-2 underline-offset-4';
};

export const getTimerWarningClass = (isNearExpiry: boolean): string => {
  return isNearExpiry ? 'text-fair animate-pulse' : '';
};
