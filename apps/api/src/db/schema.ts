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
    index('subscription_account_idx').on(t.accountId),
    check('subscription_currency_check', sql`${t.currency} IN ('VND', 'USD')`),
    check('subscription_amount_check', sql`${t.amountMinor} >= 0`),
    check('subscription_interval_check', sql`${t.intervalMonths} >= 1`),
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
