import { expect, test } from 'vitest';
import { contributionStanding, outstandingBefore, planContributionReceipt } from './index.ts';

const month = (startsOn: string, endsOn: string, allocatedMinor = 0, feeMinor = 52000) => ({
  startsOn,
  endsOn,
  feeMinor,
  allocatedMinor,
});

const ledger = [
  month('2026-10-15', '2026-11-14', 52000),
  month('2026-11-15', '2026-12-14'),
  month('2026-12-15', '2027-01-14'),
  month('2027-01-15', '2027-02-14'),
];

test('an unsettled period that started before today is overdue; due today is not', () => {
  expect(contributionStanding(ledger, '2026-12-07')).toEqual({
    paidThrough: '2026-11-14',
    nextDue: '2026-11-15',
    owedMinor: 52000,
    duePeriods: 1,
    overdueDays: 22,
    status: 'overdue',
  });
  expect(contributionStanding(ledger.slice(2), '2026-12-15')).toMatchObject({
    nextDue: '2026-12-15',
    overdueDays: 0,
    status: 'due_today',
    owedMinor: 52000,
  });
});

test('paid three months while one month overdue lands on the correct Paid-through', () => {
  const receipt = planContributionReceipt(ledger, { count: 3, receivedMinor: 156000 });
  expect(receipt).toMatchObject({ paidThrough: '2027-02-14', nextDue: null, unallocatedMinor: 0 });
  const settled = ledger.map((balance) => ({ ...balance, allocatedMinor: balance.feeMinor }));
  expect(
    contributionStanding([...settled, month('2027-02-15', '2027-03-14')], '2026-12-07'),
  ).toEqual({
    paidThrough: '2027-02-14',
    nextDue: '2027-02-15',
    owedMinor: 0,
    duePeriods: 0,
    overdueDays: 0,
    status: 'paid',
  });
});

test('a partial payment leaves the period open and counts only its remaining balance', () => {
  const partial = [
    month('2026-11-15', '2026-12-14', 52000),
    month('2026-12-15', '2027-01-14', 28000),
  ];
  expect(contributionStanding(partial, '2026-12-20')).toMatchObject({
    paidThrough: '2026-12-14',
    nextDue: '2026-12-15',
    owedMinor: 24000,
    overdueDays: 5,
    status: 'overdue',
  });
});

test('a period due within seven days is due soon; later is paid', () => {
  const upcoming = [month('2026-12-15', '2027-01-14')];
  expect(contributionStanding(upcoming, '2026-12-08').status).toBe('due_soon');
  expect(contributionStanding(upcoming, '2026-12-07').status).toBe('paid');
  expect(contributionStanding([], '2026-12-07')).toMatchObject({
    paidThrough: null,
    nextDue: null,
    status: 'paid',
  });
});

test('this month’s outstanding includes arrears but not later months', () => {
  expect(outstandingBefore(ledger, '2027-01-01')).toBe(104000);
});
