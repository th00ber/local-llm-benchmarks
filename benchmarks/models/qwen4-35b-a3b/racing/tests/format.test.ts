import { describe, expect, it } from 'vitest';
import { formatTime } from '../src/game/format';

describe('formatTime', () => {
  it('formats minutes, seconds and milliseconds', () => {
    expect(formatTime(0)).toBe('0:00.000');
    expect(formatTime(5.5)).toBe('0:05.500');
    expect(formatTime(65.25)).toBe('1:05.250');
    expect(formatTime(3599.999)).toBe('59:59.999');
  });

  it('clamps invalid values', () => {
    expect(formatTime(-3)).toBe('0:00.000');
    expect(formatTime(Number.NaN)).toBe('0:00.000');
  });
});