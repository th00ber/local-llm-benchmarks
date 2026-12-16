import { describe, it, expect } from 'vitest';
import { formatRaceTime, toKmh } from '../game/format';

describe('formatRaceTime', () => {
  it('formats zero', () => {
    expect(formatRaceTime(0)).toBe('0:00.0');
  });

  it('formats under a minute', () => {
    expect(formatRaceTime(59.99)).toBe('0:59.9');
    expect(formatRaceTime(5.4)).toBe('0:05.4');
  });

  it('formats over a minute', () => {
    expect(formatRaceTime(75.42)).toBe('1:15.4');
    expect(formatRaceTime(3661.9)).toBe('61:01.9');
  });

  it('clamps negative input', () => {
    expect(formatRaceTime(-5)).toBe('0:00.0');
  });
});

describe('toKmh', () => {
  it('converts units/s to km/h (1 unit = 1 m)', () => {
    expect(toKmh(40)).toBe(144);
    expect(toKmh(0)).toBe(0);
    expect(toKmh(-10)).toBe(36);
  });
});
