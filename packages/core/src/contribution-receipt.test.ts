import { expect, test } from 'vitest';
import { planContributionReceipt } from './index.ts';

test('80.000đ settles the oldest 52.000đ Collection period and leaves 24.000đ due on the second', () => {
  const planned = planContributionReceipt(
    [
      { startsOn: '2026-01-15', endsOn: '2026-02-14', feeMinor: 52000, allocatedMinor: 0 },
      { startsOn: '2026-02-15', endsOn: '2026-03-14', feeMinor: 52000, allocatedMinor: 0 },
    ],
    { count: 2, receivedMinor: 80000 },
  );
  expect(planned).toEqual({
    periods: [
      {
        startsOn: '2026-01-15',
        endsOn: '2026-02-14',
        feeMinor: 52000,
        allocatedMinor: 52000,
        remainingMinor: 0,
      },
      {
        startsOn: '2026-02-15',
        endsOn: '2026-03-14',
        feeMinor: 52000,
        allocatedMinor: 28000,
        remainingMinor: 24000,
      },
    ],
    unallocatedMinor: 0,
    paidThrough: '2026-02-14',
    nextDue: '2026-02-15',
  });
});

test('finishing an older partial payment advances Paid-through across the settled period after it', () => {
  const planned = planContributionReceipt(
    [
      { startsOn: '2026-01-15', endsOn: '2026-02-14', feeMinor: 52000, allocatedMinor: 50000 },
      { startsOn: '2026-02-15', endsOn: '2026-03-14', feeMinor: 52000, allocatedMinor: 52000 },
      { startsOn: '2026-03-15', endsOn: '2026-04-14', feeMinor: 52000, allocatedMinor: 0 },
    ],
    { count: 1, receivedMinor: 2000 },
  );
  expect(planned).toEqual({
    periods: [
      {
        startsOn: '2026-01-15',
        endsOn: '2026-02-14',
        feeMinor: 52000,
        allocatedMinor: 2000,
        remainingMinor: 0,
      },
    ],
    unallocatedMinor: 0,
    paidThrough: '2026-03-14',
    nextDue: '2026-03-15',
  });
});
