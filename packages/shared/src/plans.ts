import { z } from 'zod';

export const maxPlanAmountMinor = 999_999_999_999;
export const maxPlanIntervalMonths = 1200;
const currency = z.enum(['VND', 'USD']);
const civilDate = z.iso.date().refine((date) => date >= '0001-01-01');
const minorUnits = z.number().int().nonnegative();

export const PlanInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  amountMinor: minorUnits.max(maxPlanAmountMinor),
  currency,
  intervalMonths: z.number().int().min(1).max(maxPlanIntervalMonths),
  renewalAnchor: civilDate,
  paymentMethod: z.string().trim().min(1).max(100),
});

export const PlanSchema = PlanInputSchema.extend({ id: z.uuid() });
export const HomeSchema = z.object({
  today: civilDate,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  totals: z.object({ VND: minorUnits, USD: minorUnits }),
  plans: z.array(PlanSchema),
});

export type PlanInput = z.infer<typeof PlanInputSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type HomeSnapshot = z.infer<typeof HomeSchema>;
