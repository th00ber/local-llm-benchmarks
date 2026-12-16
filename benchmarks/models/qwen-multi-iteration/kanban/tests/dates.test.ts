import { describe, expect, it } from 'vitest';
import { addDaysISO, isOverdue, toISODate, todayISO } from '../src/dates';

describe('toISODate / todayISO', () => {
  it('formats a date as local YYYY-MM-DD with zero padding', () => {
    expect(toISODate(new Date(2024, 0, 5))).toBe('2024-01-05');
    expect(toISODate(new Date(2024, 11, 31))).toBe('2024-12-31');
  });

  it('todayISO uses the injected "now"', () => {
    expect(todayISO(new Date(2024, 5, 15))).toBe('2024-06-15');
  });
});

describe('addDaysISO', () => {
  it('adds days, crossing month and year boundaries', () => {
    expect(addDaysISO(1, new Date(2024, 0, 31))).toBe('2024-02-01');
    expect(addDaysISO(-1, new Date(2024, 0, 1))).toBe('2023-12-31');
    expect(addDaysISO(365, new Date(2023, 0, 1))).toBe('2024-01-01');
  });
});

describe('isOverdue', () => {
  const today = '2024-06-15';

  it('is true when the due date is strictly before today', () => {
    expect(isOverdue('2024-06-14', today)).toBe(true);
    expect(isOverdue('2020-01-01', today)).toBe(true);
  });

  it('is false for today, future dates, or no due date', () => {
    expect(isOverdue('2024-06-15', today)).toBe(false);
    expect(isOverdue('2024-06-16', today)).toBe(false);
    expect(isOverdue('', today)).toBe(false);
  });
});
