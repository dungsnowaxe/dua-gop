import { maxCollectionInstallments } from '@duagop/core';
import type { HostedMemberInput, HostingInput, StopHostingInput } from '@duagop/shared';
import { and, eq, notExists, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { contact, hostedMember, hostedPlan, subscription } from './db/schema.ts';

export function insertHosting(
  db: ReturnType<typeof drizzle>,
  scope: AccountScope,
  planId: string,
  input: HostingInput,
) {
  const existing = db
    .select({ id: hostedPlan.planId })
    .from(hostedPlan)
    .where(and(eq(hostedPlan.accountId, scope.id), eq(hostedPlan.planId, planId)));
  const selection = db
    .select({
      accountId: subscription.accountId,
      planId: subscription.id,
      collectionAnchor: sql`${input.collectionAnchor}`.as('collection_anchor'),
      cadence: sql`${input.cadence}`.as('cadence'),
      status: sql`'active'`.as('status'),
      stoppedOn: sql`NULL`.as('stopped_on'),
    })
    .from(subscription)
    .where(
      and(eq(subscription.accountId, scope.id), eq(subscription.id, planId), notExists(existing)),
    );
  return db.insert(hostedPlan).select(selection).returning({ planId: hostedPlan.planId });
}

export function hostingRepo(binding: D1Database, scope: AccountScope, planId: string) {
  const db = drizzle(binding);
  const ownedPlan = and(eq(subscription.accountId, scope.id), eq(subscription.id, planId));
  const ownedHosting = and(eq(hostedPlan.accountId, scope.id), eq(hostedPlan.planId, planId));
  const ownedMembers = and(eq(hostedMember.accountId, scope.id), eq(hostedMember.planId, planId));
  const settings = db
    .select({
      collectionAnchor: hostedPlan.collectionAnchor,
      cadence: hostedPlan.cadence,
      status: hostedPlan.status,
      stoppedOn: hostedPlan.stoppedOn,
      renewalAnchor: subscription.renewalAnchor,
      intervalMonths: subscription.intervalMonths,
      amountMinor: subscription.amountMinor,
      currency: subscription.currency,
    })
    .from(hostedPlan)
    .innerJoin(subscription, ownedPlan)
    .where(ownedHosting);
  const members = db
    .select({
      id: hostedMember.id,
      share: hostedMember.share,
      amountMinor: hostedMember.amountMinor,
      joinedOn: hostedMember.joinedOn,
      contact: { id: hostedMember.contactId, name: contact.name },
    })
    .from(hostedMember)
    .innerJoin(
      contact,
      and(eq(contact.accountId, scope.id), eq(contact.id, hostedMember.contactId)),
    )
    .where(ownedMembers)
    .orderBy(contact.name, hostedMember.id);

  // Until leaving is introduced, every fixed seat eventually overlaps.
  const fixedTotal = sql<number>`(SELECT COALESCE(SUM(${hostedMember.amountMinor}), 0) FROM ${hostedMember} WHERE ${ownedMembers})`;

  return {
    async detail() {
      const [[hosting], seats] = await db.batch([settings, members]);
      return (
        hosting && {
          ...hosting,
          members: seats.map(({ share, amountMinor, ...seat }) =>
            // The hosted_member check constraint requires a non-null amount for fixed seats.
            share === 'fixed' ? { ...seat, share, amountMinor: amountMinor! } : { ...seat, share },
          ),
        }
      );
    },
    async start(input: HostingInput) {
      const result = await insertHosting(db, scope, planId, input).get();
      if (result) return 'started';
      return (await settings.get()) ? 'already_hosted' : 'plan_not_found';
    },
    async addMember(input: HostedMemberInput) {
      const scopedContact = and(eq(contact.accountId, scope.id), eq(contact.id, input.contactId));
      const duplicate = db
        .select({ id: hostedMember.id })
        .from(hostedMember)
        .where(and(ownedMembers, eq(hostedMember.contactId, input.contactId)));
      const amount = input.share === 'fixed' ? input.amountMinor : null;
      const hosting = await settings.get();
      if (!hosting) return { error: 'hosting_not_found', status: 404 } as const;
      // The hosting schedule and provider terms cannot change in place.
      const installments = maxCollectionInstallments(hosting);
      const budgetDelta = sql<number>`((${fixedTotal} + ${amount ?? 0}) * ${installments} - ${subscription.amountMinor})`;
      // Budget check and insert share a single SQLite write so concurrent
      // confirmations cannot both spend the same remaining fixed budget.
      const selection = db
        .select({
          id: sql`${crypto.randomUUID()}`.as('member_id'),
          accountId: hostedPlan.accountId,
          planId: hostedPlan.planId,
          contactId: contact.id,
          share: sql`${input.share}`.as('share'),
          amountMinor: sql`${amount}`.as('amount_minor'),
          joinedOn: sql`${input.joinedOn}`.as('joined_on'),
          ledgerRev: sql`NULL`.as('ledger_rev'),
        })
        .from(hostedPlan)
        .innerJoin(subscription, ownedPlan)
        .innerJoin(contact, scopedContact)
        .where(
          and(
            ownedHosting,
            eq(hostedPlan.status, 'active'),
            notExists(duplicate),
            sql`${budgetDelta} <= 0`,
          ),
        );
      const result = await db
        .insert(hostedMember)
        .select(selection)
        .returning({ id: hostedMember.id })
        .get();
      if (result) return { result };
      const reason = await db
        .select({
          status: hostedPlan.status,
          contactExists: sql<number>`EXISTS (SELECT 1 FROM ${contact} WHERE ${scopedContact})`,
          duplicate: sql<number>`EXISTS ${duplicate}`,
          fixedOverBudgetMinor: budgetDelta,
        })
        .from(hostedPlan)
        .innerJoin(subscription, ownedPlan)
        .where(ownedHosting)
        .get();
      if (!reason) return { error: 'hosting_not_found', status: 404 } as const;
      if (!reason.contactExists) return { error: 'contact_not_found', status: 404 } as const;
      if (reason.status !== 'active') return { error: 'hosting_stopped', status: 409 } as const;
      if (reason.duplicate) return { error: 'contact_already_member', status: 409 } as const;
      return {
        error: 'fixed_over_budget',
        status: 409,
        fixedOverBudgetMinor: reason.fixedOverBudgetMinor,
      } as const;
    },
    async stop(status: StopHostingInput['status'], stoppedOn: string) {
      const [result] = await db
        .update(hostedPlan)
        .set({ status, stoppedOn })
        .where(and(ownedHosting, eq(hostedPlan.status, 'active')))
        .returning({ status: hostedPlan.status, stoppedOn: hostedPlan.stoppedOn });
      return result ?? ((await settings.get()) ? 'hosting_stopped' : 'hosting_not_found');
    },
  };
}
