import { nextMonthlyDate, providerCycle, providerRenewals } from './provider-renewal.ts';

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

export type CollectionQuote = { startsOn: string; providerStartsOn: string } & (
  | { hostMinor: number; dues: Record<string, number> }
  | { fixedOverBudgetMinor: number }
);

/** Quote dues by collection start, including the host's non-receivable share. */
export function collectionPeriods(
  plan: HostedSchedule,
  seats: readonly CollectionSeat[],
  start: string,
  end: string,
): CollectionQuote[] {
  const periodsPerCycle = plan.cadence === 'monthly' ? plan.intervalMonths : 1;
  const dates = providerRenewals(
    {
      renewalAnchor: plan.collectionAnchor,
      intervalMonths: plan.cadence === 'monthly' ? 1 : plan.intervalMonths,
    },
    start < plan.renewalAnchor ? plan.renewalAnchor : start,
    plan.stoppedOn && plan.stoppedOn < end ? plan.stoppedOn : end,
  );

  return dates.flatMap((startsOn): CollectionQuote[] => {
    const cycle = providerCycle(plan, startsOn);
    if (!cycle) return [];
    const period = { startsOn, providerStartsOn: cycle.start };
    const active = seats.filter(
      ({ joinedOn, leftOn }) => joinedOn <= startsOn && (!leftOn || startsOn <= leftOn),
    );
    const fixedPerPeriod = active.reduce(
      (sum, seat) => sum + (seat.share === 'fixed' ? seat.amountMinor : 0),
      0,
    );
    const remaining = plan.amountMinor - fixedPerPeriod * periodsPerCycle;
    if (remaining < 0) return [{ ...period, fixedOverBudgetMinor: -remaining }];

    const last =
      periodsPerCycle === 1 || nextMonthlyDate(startsOn, plan.collectionAnchor) >= cycle.end;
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
