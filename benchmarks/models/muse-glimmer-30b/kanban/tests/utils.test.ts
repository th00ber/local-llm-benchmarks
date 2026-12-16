import { describe, it, expect } from 'vitest';
import { isOverdue, formatDate } from '../src/utils';

describe('Utils', () => {
  it('detects overdue dates', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    expect(isOverdue(yesterdayStr)).toBe(true);
  });

  it('detects future dates as not overdue', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    expect(isOverdue(tomorrowStr)).toBe(false);
  });

  it('handles undefined dates', () => {
    expect(isOverdue(undefined)).toBe(false);
  });

  it('formats dates correctly', () => {
    const formatted = formatDate('2024-01-15');
    expect(formatted).toContain('Jan');
    expect(formatted).toContain('15');
  });
});
