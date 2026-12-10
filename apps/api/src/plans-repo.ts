import type { PlanCreate, PlanInput } from '@duagop/shared';
import { and, eq, notExists, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { account, hostedPlan, joinedPlan, subscription } from './db/schema.ts';
import { insertHosting } from './hosting-repo.ts';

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
  const select = () =>
    db
      .select({ ...fields, hostedStatus: hostedPlan.status })
      .from(subscription)
      .leftJoin(
        hostedPlan,
        and(
          eq(hostedPlan.accountId, subscription.accountId),
          eq(hostedPlan.planId, subscription.id),
        ),
      );
  return {
    list: async () =>
      (await select().where(owned).orderBy(subscription.name, subscription.id)).map(
        ({ hostedStatus, ...plan }) => (hostedStatus ? { ...plan, hostedStatus } : plan),
      ),
    get: async (id: string) => {
      const row = await select().where(byId(id)).get();
      if (!row) return undefined;
      const { hostedStatus, ...plan } = row;
      return hostedStatus ? { ...plan, hostedStatus } : plan;
    },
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
    async create(input: PlanCreate, limit: number | null) {
      const id = crypto.randomUUID();
      // The count and insert are one SQLite write, even across Worker
      // isolates. Tracked plans (hosted + joined) share one Free cap.
      const withinLimit = sql`(${limit} is null or (select count(*) from ${subscription} where ${owned}) + (select count(*) from ${joinedPlan} where ${joinedPlan.accountId} = ${scope.id}) < ${limit})`;
      const row = db
        .select({
          id: sql`${id}`.as('subscription_id'),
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
      const insert = db.insert(subscription).select(row).returning(fields);
      if (!input.hosting) return insert.get();
      // D1 runs the batch atomically. When the cap rejects the subscription,
      // the second INSERT SELECT sees no row to attach the schedule to.
      const [[created]] = await db.batch([insert, insertHosting(db, scope, id, input.hosting)]);
      return created && { ...created, hostedStatus: 'active' as const };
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
