import type { PlanInput } from '@duagop/shared';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { account, joinedPlan, subscription } from './db/schema.ts';

const fields = {
  id: subscription.id,
  name: subscription.name,
  amountMinor: subscription.amountMinor,
  currency: subscription.currency,
  intervalMonths: subscription.intervalMonths,
  renewalAnchor: subscription.renewalAnchor,
  paymentMethod: subscription.paymentMethod,
};

export function plansRepo(binding: D1Database, scope: AccountScope) {
  const db = drizzle(binding);
  const owned = eq(subscription.accountId, scope.id);
  const byId = (id: string) => and(owned, eq(subscription.id, id));
  return {
    list: () =>
      db
        .select(fields)
        .from(subscription)
        .where(owned)
        .orderBy(subscription.name, subscription.id)
        .all(),
    get: (id: string) => db.select(fields).from(subscription).where(byId(id)).get(),
    update: (id: string, input: PlanInput) =>
      db.update(subscription).set(input).where(byId(id)).returning(fields).get(),
    create(input: PlanInput, limit: number | null) {
      // The count and insert are one SQLite write, even across Worker
      // isolates. Tracked plans (hosted + joined) share one Free cap.
      const withinLimit = sql`(${limit} is null or (select count(*) from ${subscription} where ${owned}) + (select count(*) from ${joinedPlan} where ${joinedPlan.accountId} = ${scope.id}) < ${limit})`;
      const row = db
        .select({
          id: sql`${crypto.randomUUID()}`.as('subscription_id'),
          accountId: account.id,
          name: sql`${input.name}`.as('name'),
          amountMinor: sql`${input.amountMinor}`.as('amount_minor'),
          currency: sql`${input.currency}`.as('currency'),
          intervalMonths: sql`${input.intervalMonths}`.as('interval_months'),
          renewalAnchor: sql`${input.renewalAnchor}`.as('renewal_anchor'),
          paymentMethod: sql`${input.paymentMethod}`.as('payment_method'),
        })
        .from(account)
        .where(and(eq(account.id, scope.id), withinLimit));
      return db.insert(subscription).select(row).returning(fields).get();
    },
    removePersonal(id: string) {
      // All plans are ledger-free in this slice. When adding a ledger, enforce
      // protection in the same statement (and via restrictive ledger FKs).
      return db.delete(subscription).where(byId(id)).returning({ id: subscription.id }).get();
    },
  };
}
