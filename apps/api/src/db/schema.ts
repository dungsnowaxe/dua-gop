import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { auth_user } from './auth-schema.ts';

export * from './auth-schema.ts';

// Application-wide switches, stored in D1 so toggling requires no redeploy.
export const appSetting = sqliteTable('app_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    timezone: text('timezone').notNull().default('Asia/Saigon'),
    locale: text('locale').notNull().default('vi-VN'),
    plan: text('plan', { enum: ['free', 'pro'] })
      .notNull()
      .default('free'),
    planStatus: text('plan_status', { enum: ['active', 'past_due', 'canceled', 'comped'] })
      .notNull()
      .default('active'),
    entitlements: text('entitlements', { mode: 'json' })
      .notNull()
      .default(sql`'{}'`),
    billingProvider: text('billing_provider', { enum: ['payos', 'polar', 'paddle'] }),
    billingCustomerId: text('billing_customer_id'),
  },
  (t) => [
    check('account_plan_check', sql`${t.plan} IN ('free', 'pro')`),
    check(
      'account_plan_status_check',
      sql`${t.planStatus} IN ('active', 'past_due', 'canceled', 'comped')`,
    ),
    check(
      'account_billing_provider_check',
      sql`${t.billingProvider} IN ('payos', 'polar', 'paddle')`,
    ),
  ],
);

export const accountMember = sqliteTable(
  'account_member',
  {
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => auth_user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'co_owner'] }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.userId] }),
    index('account_member_user_idx').on(t.userId),
    check('account_member_role_check', sql`${t.role} IN ('owner', 'co_owner')`),
    uniqueIndex('account_member_one_owner_idx')
      .on(t.accountId)
      .where(sql`${t.role} = 'owner'`),
  ],
);

// A person in the workspace's contact book, reusable across plans (#6).
export const contact = sqliteTable(
  'contact',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
  },
  (t) => [
    index('contact_account_idx').on(t.accountId),
    uniqueIndex('contact_account_id_idx').on(t.accountId, t.id),
    check('contact_name_check', sql`${t.name} <> ''`),
  ],
);

// A plan someone else hosts: the owner's expected share and due schedule,
// kept separate from `subscription`. No ledger of money sent (#5 out of scope).
export const joinedPlan = sqliteTable(
  'joined_plan',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency', { enum: ['VND', 'USD'] }).notNull(),
    intervalMonths: integer('interval_months').notNull(),
    dueAnchor: text('due_anchor').notNull(),
    recipientContactId: text('recipient_contact_id').notNull(),
  },
  (t) => [
    index('joined_plan_account_idx').on(t.accountId),
    index('joined_plan_recipient_idx').on(t.recipientContactId),
    check('joined_plan_currency_check', sql`${t.currency} IN ('VND', 'USD')`),
    check('joined_plan_amount_check', sql`${t.amountMinor} >= 0`),
    check('joined_plan_interval_check', sql`${t.intervalMonths} >= 1`),
    // The recipient must belong to the same workspace, enforced by the
    // database, not just by query scoping.
    foreignKey({
      columns: [t.accountId, t.recipientContactId],
      foreignColumns: [contact.accountId, contact.id],
    }),
  ],
);

// Provider billing only. A collection schedule (when introduced) is independent.
export const subscription = sqliteTable(
  'subscription',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency', { enum: ['VND', 'USD'] }).notNull(),
    intervalMonths: integer('interval_months').notNull(),
    renewalAnchor: text('renewal_anchor').notNull(),
    paymentMethod: text('payment_method').notNull(),
  },
  (t) => [
    uniqueIndex('subscription_account_id_idx').on(t.accountId, t.id),
    check('subscription_currency_check', sql`${t.currency} IN ('VND', 'USD')`),
    check('subscription_amount_check', sql`${t.amountMinor} >= 0`),
    check('subscription_interval_check', sql`${t.intervalMonths} >= 1`),
  ],
);

// Hosting adds an independent collection calendar to an existing subscription.
// The owner always occupies one equal seat, without a receivable membership.
export const hostedPlan = sqliteTable(
  'hosted_plan',
  {
    accountId: text('account_id').notNull(),
    planId: text('plan_id').notNull(),
    collectionAnchor: text('collection_anchor').notNull(),
    cadence: text('cadence', { enum: ['monthly', 'match_billing'] }).notNull(),
    status: text('status', { enum: ['active', 'paused', 'cancelled'] })
      .notNull()
      .default('active'),
    stoppedOn: text('stopped_on'),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.planId] }),
    foreignKey({
      columns: [t.accountId, t.planId],
      foreignColumns: [subscription.accountId, subscription.id],
      name: 'hosted_subscription_fk',
    }).onDelete('cascade'),
    check('hosted_cadence_check', sql`${t.cadence} IN ('monthly', 'match_billing')`),
    check(
      'hosted_stop_check',
      sql`(${t.status} = 'active' AND ${t.stoppedOn} IS NULL) OR (${t.status} IN ('paused', 'cancelled') AND ${t.stoppedOn} IS NOT NULL)`,
    ),
  ],
);

export const hostedMember = sqliteTable(
  'hosted_member',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    planId: text('plan_id').notNull(),
    contactId: text('contact_id').notNull(),
    share: text('share', { enum: ['equal', 'fixed', 'exempt'] }).notNull(),
    amountMinor: integer('amount_minor'),
    joinedOn: text('joined_on').notNull(),
    // Changes on every ledger write. Receipt batches insert only while their
    // own revision is current, so concurrent confirmations cannot both apply.
    ledgerRev: text('ledger_rev'),
  },
  (t) => [
    uniqueIndex('hosted_member_contact_idx').on(t.accountId, t.planId, t.contactId),
    uniqueIndex('hosted_member_scope_idx').on(t.accountId, t.planId, t.id),
    index('hosted_member_workspace_contact_idx').on(t.accountId, t.contactId),
    foreignKey({
      columns: [t.accountId, t.planId],
      foreignColumns: [hostedPlan.accountId, hostedPlan.planId],
      name: 'hosted_member_plan_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.accountId, t.contactId],
      foreignColumns: [contact.accountId, contact.id],
      name: 'hosted_member_contact_fk',
    }),
    check(
      'hosted_member_share_check',
      sql`(${t.share} = 'fixed' AND ${t.amountMinor} IS NOT NULL AND ${t.amountMinor} >= 0) OR (${t.share} IN ('equal', 'exempt') AND ${t.amountMinor} IS NULL)`,
    ),
  ],
);

// Money actually received from one contributor (#7). Allocations to
// Collection periods are separate rows, so several receipts can share a period.
// Corrections are voids; a voided receipt stays in history.
export const contributionReceipt = sqliteTable(
  'contribution_receipt',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    planId: text('plan_id').notNull(),
    memberId: text('member_id').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency', { enum: ['VND', 'USD'] }).notNull(),
    receivedOn: text('received_on').notNull(),
    method: text('method', { enum: ['vietqr', 'bank', 'cash', 'other'] }).notNull(),
    note: text('note'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: integer('created_at').notNull(),
    voidedAt: integer('voided_at'),
  },
  (t) => [
    index('contribution_receipt_member_idx').on(t.accountId, t.memberId, t.receivedOn),
    uniqueIndex('contribution_receipt_idempotency_idx').on(t.accountId, t.idempotencyKey),
    foreignKey({
      columns: [t.accountId, t.planId, t.memberId],
      foreignColumns: [hostedMember.accountId, hostedMember.planId, hostedMember.id],
      name: 'contribution_receipt_member_fk',
    }).onDelete('cascade'),
    check(
      'contribution_receipt_amount_check',
      sql`typeof(${t.amountMinor}) = 'integer' AND ${t.amountMinor} > 0`,
    ),
    check('contribution_receipt_currency_check', sql`${t.currency} IN ('VND', 'USD')`),
    check(
      'contribution_receipt_method_check',
      sql`${t.method} IN ('vietqr', 'bank', 'cash', 'other')`,
    ),
  ],
);

// The part of a receipt applied to one Collection period. The fee is frozen at
// write time so a later price change never tops up a settled period.
export const receiptAllocation = sqliteTable(
  'receipt_allocation',
  {
    receiptId: text('receipt_id')
      .notNull()
      .references(() => contributionReceipt.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    memberId: text('member_id').notNull(),
    startsOn: text('starts_on').notNull(),
    feeMinor: integer('fee_minor').notNull(),
    allocatedMinor: integer('allocated_minor').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.receiptId, t.startsOn] }),
    index('receipt_allocation_member_idx').on(t.accountId, t.memberId, t.startsOn),
    check(
      'receipt_allocation_amount_check',
      sql`typeof(${t.allocatedMinor}) = 'integer' AND typeof(${t.feeMinor}) = 'integer' AND ${t.allocatedMinor} > 0 AND ${t.allocatedMinor} <= ${t.feeMinor}`,
    ),
  ],
);

// A platform signup allowlist, not tenant data: invited users don't have an
// account yet. Bootstrap invites can be created without an existing user.
export const signupInvite = sqliteTable(
  'signup_invite',
  {
    email: text('email').primaryKey(),
    createdBy: text('created_by').references(() => auth_user.id, { onDelete: 'cascade' }),
    redeemedAt: integer('redeemed_at'),
  },
  (t) => [
    check(
      'signup_invite_email_check',
      sql`${t.email} <> '' AND ${t.email} = lower(trim(${t.email}))`,
    ),
  ],
);
