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

function clampedDate(index: number, day: number) {
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = m === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
  return civilDate(index, Math.min(day, days));
}

function dateParts(date: string) {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return { index: monthIndex(year, month), day };
}

/** Last provider renewal on or before the supplied day, and the next renewal. */
export function providerCycle({ renewalAnchor, intervalMonths }: ProviderSchedule, date: string) {
  if (date < renewalAnchor) return undefined;
  const anchor = dateParts(renewalAnchor);
  const offset = dateParts(date).index - anchor.index;
  let index = anchor.index + Math.floor(offset / intervalMonths) * intervalMonths;
  if (date < clampedDate(index, anchor.day)) index -= intervalMonths;
  return {
    start: clampedDate(index, anchor.day),
    end: clampedDate(index + intervalMonths, anchor.day),
  };
}

export function schedulePosition(
  { renewalAnchor, intervalMonths }: ProviderSchedule,
  date: string,
) {
  const anchor = dateParts(renewalAnchor);
  const boundary = dateParts(date);
  const slot = Math.floor((boundary.index - anchor.index) / intervalMonths);
  const month = anchor.index + slot * intervalMonths;
  return month === boundary.index && dateParts(clampedDate(month, anchor.day)).day >= boundary.day
    ? slot
    : slot + 1;
}

/** Largest number of collection starts in a provider cycle, before applying membership dates. */
export function maxStartsPerCycle(provider: ProviderSchedule, collection: ProviderSchedule) {
  const anchor = dateParts(provider.renewalAnchor);
  const other = dateParts(collection.renewalAnchor);
  const usual = provider.intervalMonths / collection.intervalMonths;
  // Only aligned months can change sides of a renewal boundary when both
  // dates clamp to the same day; otherwise the count is constant.
  if (
    (other.index - anchor.index) % collection.intervalMonths !== 0 ||
    other.day < 28 ||
    other.day >= anchor.day
  )
    return usual;
  // Gregorian month lengths repeat every 400 years. Stop when the sequence
  // of provider renewal months would repeat, or at the first collision.
  let index = anchor.index;
  let previous = schedulePosition(collection, provider.renewalAnchor);
  do {
    index += provider.intervalMonths;
    const next = schedulePosition(collection, clampedDate(index, anchor.day));
    if (next - previous > usual) return next - previous;
    previous = next;
  } while ((index - anchor.index) % 4800 !== 0);
  return usual;
}

/** Inclusive end of an occurrence's coverage on the same schedule. */
export function schedulePeriodEnd(
  { renewalAnchor, intervalMonths }: ProviderSchedule,
  startsOn: string,
) {
  const nextMonth = dateParts(startsOn).index + intervalMonths;
  if (nextMonth >= 10000 * 12) return '9999-12-31';
  const nextDay = dateParts(clampedDate(nextMonth, dateParts(renewalAnchor).day)).day;
  return nextDay === 1 ? clampedDate(nextMonth - 1, 31) : civilDate(nextMonth, nextDay - 1);
}

/** Expand a validated civil-date schedule into a half-open date window. */
export function providerRenewals(
  { renewalAnchor, intervalMonths }: ProviderSchedule,
  start: string,
  end: string,
  limit = Infinity,
) {
  const [year = 0, month = 1, day = 1] = renewalAnchor.split('-').map(Number);
  const [firstYear = 0, firstMonth = 1] = start.split('-').map(Number);
  const anchor = monthIndex(year, month);
  const offset = monthIndex(firstYear, firstMonth) - anchor;
  const first = anchor + Math.max(0, Math.ceil(offset / intervalMonths)) * intervalMonths;
  const dates: string[] = [];
  for (
    let index = first;
    dates.length < limit && index < 10000 * 12 && civilDate(index, 1) < end;
    index += intervalMonths
  ) {
    const date = clampedDate(index, day);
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
