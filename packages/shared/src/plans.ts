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

export const ContactInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const ContactSchema = ContactInputSchema.extend({ id: z.uuid() });

export const HostingInputSchema = z.object({
  collectionAnchor: civilDate,
  cadence: z.enum(['monthly', 'match_billing']),
});
export const PlanCreateSchema = PlanInputSchema.extend({ hosting: HostingInputSchema.optional() });
const hostingStatus = z.enum(['active', 'paused', 'cancelled']);
export const StopHostingInputSchema = z.object({ status: z.enum(['paused', 'cancelled']) });
const fixedTerms = z.strictObject({
  joinedOn: civilDate,
  share: z.literal('fixed'),
  amountMinor: minorUnits.max(maxPlanAmountMinor),
});
const otherTerms = z.strictObject({ joinedOn: civilDate, share: z.enum(['equal', 'exempt']) });
export const HostedTermsSchema = z.discriminatedUnion('share', [fixedTerms, otherTerms]);
export const HostedMemberInputSchema = z.discriminatedUnion('share', [
  fixedTerms.extend({ contactId: z.uuid() }),
  otherTerms.extend({ contactId: z.uuid() }),
]);
export type HostedTerms = z.infer<typeof HostedTermsSchema>;
export const CollectionWindowSchema = z
  .object({ from: civilDate, to: civilDate })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    return days > 0 && days <= 731;
  });

export const ReceiptPreviewInputSchema = z.object({
  count: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(60)),
  receivedMinor: z
    .string()
    .regex(/^\d{1,15}$/)
    .transform(Number)
    .pipe(minorUnits),
});

export type HostingInput = z.infer<typeof HostingInputSchema>;
export type StopHostingInput = z.infer<typeof StopHostingInputSchema>;
export type HostedMemberInput = z.infer<typeof HostedMemberInputSchema>;

// A plan someone else hosts: expected dues only, no outgoing ledger.
export const JoinedPlanInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  amountMinor: minorUnits.max(maxPlanAmountMinor),
  currency,
  intervalMonths: z.number().int().min(1).max(maxPlanIntervalMonths),
  dueAnchor: civilDate,
  recipientContactId: z.uuid(),
});

export const JoinedPlanSchema = JoinedPlanInputSchema.extend({
  id: z.uuid(),
  recipient: ContactSchema,
});

export const PlanSchema = PlanInputSchema.extend({
  id: z.uuid(),
  hostedStatus: hostingStatus.optional(),
});
const period = z.object({ startsOn: civilDate, providerStartsOn: civilDate });
export const HostingDetailSchema = HostingInputSchema.extend({
  status: hostingStatus,
  stoppedOn: civilDate.nullable(),
  members: z.array(
    z.object({
      id: z.uuid(),
      contact: ContactSchema,
      share: z.enum(['equal', 'fixed', 'exempt']),
      amountMinor: minorUnits.nullable().optional(),
      joinedOn: civilDate,
    }),
  ),
  periods: z.array(
    z.union([
      period.extend({ hostMinor: minorUnits, dues: z.record(z.uuid(), minorUnits) }),
      period.extend({ fixedOverBudgetMinor: minorUnits }),
    ]),
  ),
});
export type HostingDetail = z.infer<typeof HostingDetailSchema>;
export type PlanCreate = z.infer<typeof PlanCreateSchema>;
export const HomeSchema = z.object({
  today: civilDate,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  totals: z.object({ VND: minorUnits, USD: minorUnits }),
  plans: z.array(PlanSchema),
  joinedPlans: z.array(JoinedPlanSchema),
});

export type ContactInput = z.infer<typeof ContactInputSchema>;
export type Contact = z.infer<typeof ContactSchema>;
export type JoinedPlanInput = z.infer<typeof JoinedPlanInputSchema>;
export type JoinedPlan = z.infer<typeof JoinedPlanSchema>;

export type PlanInput = z.infer<typeof PlanInputSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type HomeSnapshot = z.infer<typeof HomeSchema>;
