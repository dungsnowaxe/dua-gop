import type { JoinedPlanInput } from '@duagop/shared';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { account, contact, joinedPlan, subscription } from './db/schema.ts';

const fields = {
  id: joinedPlan.id,
  name: joinedPlan.name,
  amountMinor: joinedPlan.amountMinor,
  currency: joinedPlan.currency,
  intervalMonths: joinedPlan.intervalMonths,
  dueAnchor: joinedPlan.dueAnchor,
  recipientContactId: joinedPlan.recipientContactId,
  recipientName: contact.name,
};

type JoinedPlanRow = {
  id: string;
  name: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
  intervalMonths: number;
  dueAnchor: string;
  recipientContactId: string;
  recipientName: string | null;
};

function withRecipient(row: JoinedPlanRow) {
  return {
    id: row.id,
    name: row.name,
    amountMinor: row.amountMinor,
    currency: row.currency,
    intervalMonths: row.intervalMonths,
    dueAnchor: row.dueAnchor,
    recipientContactId: row.recipientContactId,
    recipient: { id: row.recipientContactId, name: row.recipientName },
  };
}

export function joinedPlansRepo(binding: D1Database, scope: AccountScope) {
  const db = drizzle(binding);
  const owned = eq(joinedPlan.accountId, scope.id);
  const byId = (id: string) => and(owned, eq(joinedPlan.id, id));
  const select = () =>
    db
      .select(fields)
      .from(joinedPlan)
      .innerJoin(contact, eq(contact.id, joinedPlan.recipientContactId));
  const list = () =>
    select()
      .where(owned)
      .orderBy(joinedPlan.name, joinedPlan.id)
      .all()
      .then((rows) => rows.map(withRecipient));
  const get = (id: string) =>
    select()
      .where(byId(id))
      .get()
      .then((row: JoinedPlanRow | undefined) => row && withRecipient(row));
  return {
    list,
    get,
    recipientExists: (contactId: string) =>
      db
        .select({ id: contact.id })
        .from(contact)
        .where(and(eq(contact.accountId, scope.id), eq(contact.id, contactId)))
        .get(),
    create(input: JoinedPlanInput, limit: number | null) {
      // Tracked plans (hosted + joined) share one Free cap. The count and
      // insert are one SQLite write, even across Worker isolates, and the
      // recipient subquery keeps it scoped to this workspace.
      const withinLimit = sql`(${limit} is null or (select count(*) from ${subscription} where ${subscription.accountId} = ${scope.id}) + (select count(*) from ${joinedPlan} where ${owned}) < ${limit})`;
      const row = db
        .select({
          id: sql`${crypto.randomUUID()}`.as('joined_plan_id'),
          accountId: account.id,
          name: sql`${input.name}`.as('name'),
          amountMinor: sql`${input.amountMinor}`.as('amount_minor'),
          currency: sql`${input.currency}`.as('currency'),
          intervalMonths: sql`${input.intervalMonths}`.as('interval_months'),
          dueAnchor: sql`${input.dueAnchor}`.as('due_anchor'),
          // Scoped to this workspace by the composite foreign key on
          // (account_id, recipient_contact_id), after the route precheck.
          recipientContactId: sql`${input.recipientContactId}`.as('recipient_contact_id'),
        })
        .from(account)
        .where(and(eq(account.id, scope.id), withinLimit));
      return db
        .insert(joinedPlan)
        .select(row)
        .returning({ id: joinedPlan.id })
        .get()
        .then((row) => row && get(row.id));
    },
    update: (id: string, input: JoinedPlanInput) =>
      db
        .update(joinedPlan)
        .set(input)
        .where(byId(id))
        .returning({ id: joinedPlan.id })
        .get()
        .then((row) => row && get(id)),
    remove: (id: string) =>
      db.delete(joinedPlan).where(byId(id)).returning({ id: joinedPlan.id }).get(),
  };
}
