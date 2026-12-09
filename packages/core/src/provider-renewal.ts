type ProviderSchedule = { renewalAnchor: string; intervalMonths: number };

type ProviderCharge = ProviderSchedule & {
  currency: 'VND' | 'USD';
  amountMinor: number;
};

function monthIndex(year: number, month: number) {
  return year * 12 + month - 1;
}

function civilDate(index: number, day: number) {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Expand a validated civil-date schedule into a half-open date window. */
export function providerRenewals(
  { renewalAnchor, intervalMonths }: ProviderSchedule,
  start: string,
  end: string,
) {
  const [year = 0, month = 1, day = 1] = renewalAnchor.split('-').map(Number);
  const [firstYear = 0, firstMonth = 1] = start.split('-').map(Number);
  const anchor = monthIndex(year, month);
  const offset = monthIndex(firstYear, firstMonth) - anchor;
  const first = anchor + Math.max(0, Math.ceil(offset / intervalMonths)) * intervalMonths;
  const dates: string[] = [];
  for (
    let index = first;
    index < 10000 * 12 && civilDate(index, 1) < end;
    index += intervalMonths
  ) {
    const y = Math.floor(index / 12);
    const m = (index % 12) + 1;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const days = m === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
    const date = civilDate(index, Math.min(day, days));
    if (date >= start && date < end) dates.push(date);
  }
  return dates;
}

/** Expected provider charges, not receipts, in the workspace's current month. */
export function providerMonth(plans: readonly ProviderCharge[], now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (name: string) => Number(parts.find(({ type }) => type === name)?.value);
  const index = monthIndex(part('year'), part('month'));
  const start = civilDate(index, 1);
  const end = civilDate(index + 1, 1);
  const totals = { VND: 0, USD: 0 };
  for (const plan of plans) {
    totals[plan.currency] += providerRenewals(plan, start, end).length * plan.amountMinor;
  }
  return { today: civilDate(index, part('day')), month: start.slice(0, 7), totals };
}
