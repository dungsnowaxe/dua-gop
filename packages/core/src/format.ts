/**
 * Format an integer VND amount as Northern Vietnamese UI copy (e.g. `52.000đ`).
 * Always uses integer minor units (1 = 1đ for VND) — never floats.
 */
export function formatVnd(amountMinor: number): string {
  if (!Number.isInteger(amountMinor)) {
    throw new RangeError(`VND amount must be an integer, got ${amountMinor}`);
  }
  return `${new Intl.NumberFormat('vi-VN').format(amountMinor)}đ`;
}

/**
 * Format an ISO civil date string (`YYYY-MM-DD`) as `dd/mm/yyyy`.
 */
export function formatCivilDate(civilDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDate);
  if (!match) {
    throw new RangeError(`Invalid civil date: ${civilDate}`);
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}
