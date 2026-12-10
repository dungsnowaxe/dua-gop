import type { PlanInput } from '@duagop/shared';
import { and, eq, notExists, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { account, hostedPlan, joinedPlan, subscription } from './db/schema.ts';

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
  const notHosted = (id: string) =>
    notExists(
      db
        .select({ id: hostedPlan.planId })
        .from(hostedPlan)
        .where(and(eq(hostedPlan.accountId, scope.id), eq(hostedPlan.planId, id))),
    );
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
      db
        .update(subscription)
        .set(input)
        .where(
          and(
            byId(id),
            or(
              notHosted(id),
              and(
                eq(subscription.amountMinor, input.amountMinor),
                eq(subscription.currency, input.currency),
                eq(subscription.intervalMonths, input.intervalMonths),
                eq(subscription.renewalAnchor, input.renewalAnchor),
              ),
            ),
          ),
        )
        .returning(fields)
        .get(),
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
      // Stopped hosting retains collection history. Only a personal plan can be removed.
      return db
        .delete(subscription)
        .where(and(byId(id), notHosted(id)))
        .returning({ id: subscription.id })
        .get();
    },
  };
}
