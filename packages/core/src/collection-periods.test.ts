import { expect, test } from 'vitest';
import { collectionPeriods } from './index.ts';

test('clamped dates can put two collection starts in one provider cycle without charging twice', () => {
  const periods = collectionPeriods(
    {
      renewalAnchor: '2024-01-31',
      intervalMonths: 1,
      amountMinor: 120,
      collectionAnchor: '2024-01-30',
      cadence: 'monthly',
    },
    [{ id: 'a', share: 'equal', joinedOn: '2024-01-01' }],
    '2024-02-01',
    '2024-04-01',
  );
  expect(periods).toMatchObject([
    { startsOn: '2024-02-29', providerStartsOn: '2024-02-29', hostMinor: 30, dues: { a: 30 } },
    { startsOn: '2024-03-30', providerStartsOn: '2024-02-29', hostMinor: 30, dues: { a: 30 } },
  ]);
});

test('a mid-period join starts at the next clamped date and the owner covers the rounding', () => {
  const periods = collectionPeriods(
    {
      renewalAnchor: '2024-01-31',
      intervalMonths: 1,
      amountMinor: 250000,
      collectionAnchor: '2024-01-31',
      cadence: 'match_billing',
    },
    [
      { id: 'fixed', share: 'fixed', amountMinor: 50000, joinedOn: '2024-01-31' },
      { id: 'a', share: 'equal', joinedOn: '2024-02-01' },
      { id: 'b', share: 'equal', joinedOn: '2024-02-29', leftOn: '2024-03-01' },
    ],
    '2024-01-31',
    '2024-04-01',
  );
  expect(periods).toMatchObject([
    {
      startsOn: '2024-01-31',
      providerStartsOn: '2024-01-31',
      hostMinor: 200000,
      dues: { fixed: 50000 },
    },
    {
      startsOn: '2024-02-29',
      providerStartsOn: '2024-02-29',
      hostMinor: 66668,
      dues: { fixed: 50000, a: 66666, b: 66666 },
    },
    {
      startsOn: '2024-03-31',
      providerStartsOn: '2024-03-31',
      hostMinor: 100000,
      dues: { fixed: 50000, a: 100000 },
    },
  ]);
});

test('a day-15 collection belongs to the day-31 provider cycle containing its start', () => {
  const plan = {
    renewalAnchor: '2025-01-31',
    intervalMonths: 3,
    amountMinor: 310,
    collectionAnchor: '2025-01-15',
    cadence: 'monthly' as const,
  };
  const periods = collectionPeriods(
    plan,
    [
      { id: 'equal', share: 'equal', joinedOn: '2025-01-01' },
      { id: 'fixed', share: 'fixed', amountMinor: 10, joinedOn: '2025-01-01' },
      { id: 'exempt', share: 'exempt', joinedOn: '2025-01-01' },
    ],
    '2025-01-01',
    '2025-06-01',
  );
  expect(periods).toMatchObject([
    {
      startsOn: '2025-02-15',
      providerStartsOn: '2025-01-31',
      hostMinor: 46,
      dues: { equal: 46, fixed: 10, exempt: 0 },
    },
    {
      startsOn: '2025-03-15',
      providerStartsOn: '2025-01-31',
      hostMinor: 46,
      dues: { equal: 46, fixed: 10, exempt: 0 },
    },
    {
      startsOn: '2025-04-15',
      providerStartsOn: '2025-01-31',
      hostMinor: 48,
      dues: { equal: 48, fixed: 10, exempt: 0 },
    },
    {
      startsOn: '2025-05-15',
      providerStartsOn: '2025-04-30',
      hostMinor: 46,
      dues: { equal: 46, fixed: 10, exempt: 0 },
    },
  ]);
});
