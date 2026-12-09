import { expect, test } from 'vitest';
import { providerMonth, providerRenewals } from './provider-renewal.ts';

test.each([
  ['2025-01-31', 1, '2025-01-01', '2025-04-01', ['2025-01-31', '2025-02-28', '2025-03-31']],
  ['2024-01-31', 1, '2024-02-01', '2024-04-01', ['2024-02-29', '2024-03-31']],
  [
    '2024-02-29',
    12,
    '2025-02-01',
    '2028-03-01',
    ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'],
  ],
  ['2026-01-31', 3, '2026-04-30', '2026-07-31', ['2026-04-30']],
  ['2026-05-01', 1, '2026-03-01', '2026-05-01', []],
] as const)('expands %s every %i months in [%s, %s)', (anchor, months, start, end, expected) => {
  expect(providerRenewals({ renewalAnchor: anchor, intervalMonths: months }, start, end)).toEqual(
    expected,
  );
});

test('totals the workspace calendar month, including past renewals but not the next month or FX', () => {
  const plan = { intervalMonths: 1, currency: 'VND', amountMinor: 52000 } as const;
  const plans = [
    { ...plan, renewalAnchor: '2025-12-31' },
    { ...plan, renewalAnchor: '2026-01-20' },
    { ...plan, renewalAnchor: '2026-02-01', amountMinor: 999999 },
    { ...plan, renewalAnchor: '2026-01-01', currency: 'USD', amountMinor: 1999 },
  ] as const;
  const instant = new Date('2026-01-31T17:00:00Z');
  expect(providerMonth(plans, instant, 'UTC')).toMatchObject({
    month: '2026-01',
    totals: { VND: 104000, USD: 1999 },
  });
  expect(providerMonth(plans, instant, 'Asia/Saigon')).toMatchObject({
    today: '2026-02-01',
    month: '2026-02',
    totals: { VND: 1103999, USD: 1999 },
  });
});
