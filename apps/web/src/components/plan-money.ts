import { formatVnd } from '@duagop/core';
import type { Plan } from '@duagop/shared';

const usd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
export const planMoney = (amount: number, currency: Plan['currency']) =>
  currency === 'VND' ? formatVnd(amount) : `$${usd.format(amount / 100)}`;
