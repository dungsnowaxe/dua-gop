import { describe, expect, test } from 'vitest';
import { formatCivilDate, formatVnd } from './format.ts';

describe('format', () => {
  test('formats integer VND with dot separator and đ suffix', () => {
    expect(formatVnd(52_000)).toBe('52.000đ');
    expect(formatVnd(0)).toBe('0đ');
  });

  test('rejects non-integer VND amounts', () => {
    expect(() => formatVnd(52.5)).toThrow(RangeError);
  });

  test('formats civil date YYYY-MM-DD as dd/mm/yyyy', () => {
    expect(formatCivilDate('2026-12-08')).toBe('08/12/2026');
  });

  test('rejects malformed civil dates', () => {
    expect(() => formatCivilDate('08/12/2026')).toThrow(RangeError);
  });
});
