import type { ContributionBalance } from './contribution-receipt.ts';

export type ContributionStatus = 'paid' | 'due_soon' | 'due_today' | 'overdue';

export type ContributionStanding = {
  /** End of the last consecutive settled Collection period, or null. */
  paidThrough: string | null;
  /** Start of the earliest unsettled Collection period, or null when none is scheduled. */
  nextDue: string | null;
  /** Unpaid balance on periods that started on or before today. */
  owedMinor: number;
  /** Unsettled periods that started on or before today (arrears plus the current one). */
  duePeriods: number;
  /** Days since the earliest unsettled period started, when it started before today. */
  overdueDays: number;
  status: ContributionStatus;
};

/** "Sắp đến hạn" is due within seven days (v1 design-review decisions). */
export const dueSoonDays = 7;

function dayNumber(date: string) {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

/**
 * Derive a member's standing from their balances (v1 §3). The balances must
 * cover every period from the start of the member's ledger through today, plus
 * the first period after today, so Next due is known.
 */
export function contributionStanding(
  balances: readonly ContributionBalance[],
  today: string,
): ContributionStanding {
  let paidThrough: string | null = null;
  let nextDue: string | null = null;
  let owedMinor = 0;
  let duePeriods = 0;
  for (const balance of balances.toSorted((a, b) => a.startsOn.localeCompare(b.startsOn))) {
    const remainingMinor = Math.max(0, balance.feeMinor - balance.allocatedMinor);
    if (remainingMinor > 0) nextDue ??= balance.startsOn;
    if (nextDue === null) paidThrough = balance.endsOn;
    if (balance.startsOn <= today && remainingMinor > 0) {
      owedMinor += remainingMinor;
      duePeriods += 1;
    }
  }
  const overdueDays =
    nextDue !== null && nextDue < today ? dayNumber(today) - dayNumber(nextDue) : 0;
  const status: ContributionStatus =
    nextDue === null || dayNumber(nextDue) - dayNumber(today) > dueSoonDays
      ? 'paid'
      : overdueDays > 0
        ? 'overdue'
        : nextDue === today
          ? 'due_today'
          : 'due_soon';
  return { paidThrough, nextDue, owedMinor, duePeriods, overdueDays, status };
}

/** Unpaid balance on periods that start before `end` (exclusive), including arrears. */
export function outstandingBefore(balances: readonly ContributionBalance[], end: string) {
  return balances.reduce(
    (sum, { startsOn, feeMinor, allocatedMinor }) =>
      startsOn < end ? sum + Math.max(0, feeMinor - allocatedMinor) : sum,
    0,
  );
}
