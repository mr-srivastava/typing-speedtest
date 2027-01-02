import { describe, expect, it } from 'vitest';
import { calculateCharacterAccuracy, calculateWpm, resolveTestElapsedSeconds } from './scoring';

describe('typing-test scoring', () => {
  it('preserves the five-character WPM convention', () => {
    expect(calculateWpm(50, 50)).toBe(12);
    expect(calculateWpm(50, 0)).toBe(0);
  });

  it('uses a one-second floor for active time and word tests', () => {
    expect(
      resolveTestElapsedSeconds({
        mode: 'time',
        elapsedSeconds: 0,
        timerDuration: 60,
        timerRemaining: 60,
      }),
    ).toBe(1);
    expect(
      resolveTestElapsedSeconds({
        mode: 'time',
        elapsedSeconds: 50,
        timerDuration: 60,
        timerRemaining: 10,
      }),
    ).toBe(50);
    expect(resolveTestElapsedSeconds({ mode: 'words', elapsedSeconds: 0 })).toBe(1);
  });
});

describe('calculateCharacterAccuracy', () => {
  it('is the share of typed characters that are correct', () => {
    expect(calculateCharacterAccuracy(96, 100)).toBe(96);
    expect(calculateCharacterAccuracy(0, 0)).toBe(0);
  });
});
