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

export const ReceiptMethodSchema = z.enum(['vietqr', 'bank', 'cash', 'other']);
export const ReceiptInputSchema = z.object({
  count: z.number().int().min(1).max(60),
  receivedMinor: z.number().int().min(1).max(maxPlanAmountMinor),
  receivedOn: civilDate,
  method: ReceiptMethodSchema,
  note: z.string().trim().max(200).optional(),
  idempotencyKey: z.uuid(),
});
const contributionStatus = z.enum(['paid', 'due_soon', 'due_today', 'overdue']);
export const StandingSchema = z.object({
  paidThrough: civilDate.nullable(),
  nextDue: civilDate.nullable(),
  owedMinor: minorUnits,
  duePeriods: z.number().int().nonnegative(),
  overdueDays: z.number().int().nonnegative(),
  status: contributionStatus,
});
export const ReceiptSchema = z.object({
  id: z.uuid(),
  memberId: z.uuid(),
  amountMinor: minorUnits,
  currency,
  receivedOn: civilDate,
  method: ReceiptMethodSchema,
  note: z.string().nullable(),
  voided: z.boolean(),
  periods: z.array(z.object({ startsOn: civilDate, allocatedMinor: minorUnits })),
});
export const HostingLedgerSchema = z.object({
  today: civilDate,
  standings: z.record(z.uuid(), StandingSchema),
  receipts: z.array(ReceiptSchema),
});
export const ReceiptPreviewSchema = z.object({
  currency,
  openPeriods: z.number().int().nonnegative(),
  periods: z.array(
    z.object({
      startsOn: civilDate,
      endsOn: civilDate,
      feeMinor: minorUnits,
      allocatedMinor: minorUnits,
      remainingMinor: minorUnits,
    }),
  ),
  unallocatedMinor: minorUnits,
  paidThrough: civilDate.nullable(),
  nextDue: civilDate.nullable(),
});
export type ReceiptPreview = z.infer<typeof ReceiptPreviewSchema>;
export const ReceiptResultSchema = z.object({ receipt: ReceiptSchema, standing: StandingSchema });

export type ReceiptInput = z.infer<typeof ReceiptInputSchema>;
export type ReceiptMethod = z.infer<typeof ReceiptMethodSchema>;
export type Standing = z.infer<typeof StandingSchema>;
export type Receipt = z.infer<typeof ReceiptSchema>;
export type HostingLedger = z.infer<typeof HostingLedgerSchema>;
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
  collection: z.object({
    /** Outstanding on periods starting this month, plus older arrears. */
    owed: z.object({ VND: minorUnits, USD: minorUnits }),
    /** Money actually received this month, by paid date. */
    collected: z.object({ VND: minorUnits, USD: minorUnits }),
    overdue: z.array(
      z.object({
        planId: z.uuid(),
        planName: z.string(),
        memberId: z.uuid(),
        name: z.string(),
        currency,
        owedMinor: minorUnits,
        overdueDays: z.number().int().positive(),
      }),
    ),
    /** Contributor statuses per hosted plan, for the "2/4 đã góp" summary. */
    plans: z.record(z.uuid(), z.array(contributionStatus)),
  }),
});

export type ContactInput = z.infer<typeof ContactInputSchema>;
export type Contact = z.infer<typeof ContactSchema>;
export type JoinedPlanInput = z.infer<typeof JoinedPlanInputSchema>;
export type JoinedPlan = z.infer<typeof JoinedPlanSchema>;

export type PlanInput = z.infer<typeof PlanInputSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type HomeSnapshot = z.infer<typeof HomeSchema>;
