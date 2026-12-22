export type ContributionBalance = {
  startsOn: string;
  endsOn: string;
  feeMinor: number;
  allocatedMinor: number;
};

/** Preview one receipt against a member's balances, without mutating history.
 * Include the first open period beyond the selection to report its Next due.
 */
export function planContributionReceipt(
  balances: readonly ContributionBalance[],
  { count, receivedMinor }: { count: number; receivedMinor: number },
) {
  let unallocatedMinor = receivedMinor;
  let paidThrough: string | null = null;
  let nextDue: string | null = null;
  const periods: {
    startsOn: string;
    endsOn: string;
    feeMinor: number;
    allocatedMinor: number;
    remainingMinor: number;
  }[] = [];
  for (const balance of balances.toSorted((a, b) => a.startsOn.localeCompare(b.startsOn))) {
    const { startsOn, endsOn, feeMinor } = balance;
    let remainingMinor = Math.max(0, feeMinor - balance.allocatedMinor);
    if (remainingMinor > 0 && periods.length < count) {
      const allocatedMinor = Math.min(unallocatedMinor, remainingMinor);
      remainingMinor -= allocatedMinor;
      unallocatedMinor -= allocatedMinor;
      periods.push({ startsOn, endsOn, feeMinor, allocatedMinor, remainingMinor });
    }
    if (remainingMinor > 0) nextDue ??= startsOn;
    if (nextDue === null) paidThrough = balance.endsOn;
  }
  return { periods, unallocatedMinor, paidThrough, nextDue };
}
