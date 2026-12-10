import {
  maxStartsPerCycle,
  providerCycle,
  providerRenewals,
  schedulePeriodEnd,
  schedulePosition,
} from './provider-renewal.ts';

type HostedSchedule = {
  renewalAnchor: string;
  intervalMonths: number;
  amountMinor: number;
  collectionAnchor: string;
  cadence: 'monthly' | 'match_billing';
  stoppedOn?: string | null;
};

export type CollectionSeat = { id: string; joinedOn: string; leftOn?: string | null } & (
  | { share: 'fixed'; amountMinor: number }
  | { share: 'equal' | 'exempt'; amountMinor?: never }
);

export type CollectionQuote = { startsOn: string; endsOn: string; providerStartsOn: string } & (
  | { hostMinor: number; dues: Record<string, number> }
  | { fixedOverBudgetMinor: number }
);

function collectionSchedule(plan: HostedSchedule) {
  return {
    renewalAnchor: plan.collectionAnchor,
    intervalMonths: plan.cadence === 'monthly' ? 1 : plan.intervalMonths,
  };
}

export function maxCollectionInstallments(plan: HostedSchedule) {
  return maxStartsPerCycle(plan, collectionSchedule(plan));
}

/** Quote dues by collection start, including the host's non-receivable share. */
export function collectionPeriods(
  plan: HostedSchedule,
  seats: readonly CollectionSeat[],
  start: string,
  end: string,
  limit = Infinity,
): CollectionQuote[] {
  const schedule = collectionSchedule(plan);
  const dates = providerRenewals(
    schedule,
    start < plan.renewalAnchor ? plan.renewalAnchor : start,
    plan.stoppedOn && plan.stoppedOn < end ? plan.stoppedOn : end,
    limit,
  );

  return dates.flatMap((startsOn): CollectionQuote[] => {
    const cycle = providerCycle(plan, startsOn);
    if (!cycle) return [];
    const period = {
      startsOn,
      endsOn: schedulePeriodEnd(schedule, startsOn),
      providerStartsOn: cycle.start,
    };
    const active = seats.filter(
      ({ joinedOn, leftOn }) => joinedOn <= startsOn && (!leftOn || startsOn <= leftOn),
    );
    const fixedPerPeriod = active.reduce(
      (sum, seat) => sum + (seat.share === 'fixed' ? seat.amountMinor : 0),
      0,
    );
    // Usually N for monthly collection or 1 for matching cadence. When
    // independently clamped days coincide, budget all starts in this cycle.
    const endSlot = schedulePosition(schedule, cycle.end);
    const periodsPerCycle = endSlot - schedulePosition(schedule, cycle.start);
    const remaining = plan.amountMinor - fixedPerPeriod * periodsPerCycle;
    if (remaining < 0) return [{ ...period, fixedOverBudgetMinor: -remaining }];

    const last = endSlot - schedulePosition(schedule, startsOn) === 1;
    const equalCount = 1 + active.filter(({ share }) => share === 'equal').length;
    const equalPerCycle = Math.floor(remaining / equalCount);
    const installment = (amount: number) =>
      Math.floor(amount / periodsPerCycle) + (last ? amount % periodsPerCycle : 0);
    const dues = Object.fromEntries(
      active.map((seat) => [
        seat.id,
        seat.share === 'fixed'
          ? seat.amountMinor
          : seat.share === 'exempt'
            ? 0
            : installment(equalPerCycle),
      ]),
    );
    return [
      { ...period, dues, hostMinor: installment(remaining - equalPerCycle * (equalCount - 1)) },
    ];
  });
}
