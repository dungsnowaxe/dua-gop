import {
  collectionPeriods,
  contributionStanding,
  outstandingBefore,
  planContributionReceipt,
  type CollectionSeat,
  type ContributionBalance,
} from '@duagop/core';
import type { Receipt, ReceiptInput } from '@duagop/shared';
import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import {
  contact,
  contributionReceipt,
  hostedMember,
  hostedPlan,
  receiptAllocation,
  subscription,
} from './db/schema.ts';

type Schedule = Parameters<typeof collectionPeriods>[0];
type Seat = CollectionSeat & { contactId?: string };
type Allocations = Map<string, { feeMinor: number; allocatedMinor: number }>;

const endOfTime = '9999-12-32';

export function dayAfter(date: string, days = 1) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function nextMonthStart(month: string) {
  const [year = 0, index = 1] = month.split('-').map(Number);
  return index === 12
    ? `${String(year + 1).padStart(4, '0')}-01-01`
    : `${String(year).padStart(4, '0')}-${String(index + 1).padStart(2, '0')}-01`;
}

/**
 * A member's balances from the start of their ledger. Fees already allocated
 * keep their frozen amount; open periods use the current quote.
 */
export function memberBalances(
  schedule: Schedule,
  seats: readonly CollectionSeat[],
  memberId: string,
  joinedOn: string,
  allocations: Allocations,
  window: { end: string; after?: number } | { limit: number },
) {
  const quotes =
    'limit' in window
      ? collectionPeriods(schedule, seats, joinedOn, endOfTime, window.limit)
      : [
          ...collectionPeriods(schedule, seats, joinedOn, window.end),
          ...collectionPeriods(
            schedule,
            seats,
            window.end < joinedOn ? joinedOn : window.end,
            endOfTime,
            window.after ?? 1,
          ),
        ];
  const balances: ContributionBalance[] = [];
  let fixedOverBudgetMinor: number | undefined;
  for (const quote of quotes) {
    if ('fixedOverBudgetMinor' in quote) {
      fixedOverBudgetMinor ??= quote.fixedOverBudgetMinor;
      continue;
    }
    const allocated = allocations.get(quote.startsOn);
    const feeMinor = allocated?.feeMinor ?? quote.dues[memberId];
    if (feeMinor === undefined) continue;
    balances.push({
      startsOn: quote.startsOn,
      endsOn: quote.endsOn,
      feeMinor,
      allocatedMinor: allocated?.allocatedMinor ?? 0,
    });
  }
  return { balances, fixedOverBudgetMinor };
}

export function ledgerRepo(binding: D1Database, scope: AccountScope) {
  const db = drizzle(binding);
  const liveAllocations = (planId?: string) =>
    db
      .select({
        memberId: receiptAllocation.memberId,
        startsOn: receiptAllocation.startsOn,
        feeMinor: sql<number>`MAX(${receiptAllocation.feeMinor})`,
        allocatedMinor: sql<number>`SUM(${receiptAllocation.allocatedMinor})`,
      })
      .from(receiptAllocation)
      .innerJoin(
        contributionReceipt,
        and(
          eq(contributionReceipt.accountId, scope.id),
          eq(contributionReceipt.id, receiptAllocation.receiptId),
          isNull(contributionReceipt.voidedAt),
          planId ? eq(contributionReceipt.planId, planId) : undefined,
        ),
      )
      .where(eq(receiptAllocation.accountId, scope.id))
      .groupBy(receiptAllocation.memberId, receiptAllocation.startsOn);

  function byMember(rows: Awaited<ReturnType<typeof liveAllocations>>) {
    const map = new Map<string, Allocations>();
    for (const { memberId, startsOn, feeMinor, allocatedMinor } of rows) {
      const member = map.get(memberId) ?? new Map();
      member.set(startsOn, { feeMinor, allocatedMinor });
      map.set(memberId, member);
    }
    return map;
  }

  const schedules = (planId?: string) =>
    db
      .select({
        planId: hostedPlan.planId,
        name: subscription.name,
        collectionAnchor: hostedPlan.collectionAnchor,
        cadence: hostedPlan.cadence,
        stoppedOn: hostedPlan.stoppedOn,
        renewalAnchor: subscription.renewalAnchor,
        intervalMonths: subscription.intervalMonths,
        amountMinor: subscription.amountMinor,
        currency: subscription.currency,
      })
      .from(hostedPlan)
      .innerJoin(
        subscription,
        and(eq(subscription.accountId, scope.id), eq(subscription.id, hostedPlan.planId)),
      )
      .where(
        and(eq(hostedPlan.accountId, scope.id), planId ? eq(hostedPlan.planId, planId) : undefined),
      );

  const seats = (planId?: string) =>
    db
      .select({
        id: hostedMember.id,
        planId: hostedMember.planId,
        share: hostedMember.share,
        amountMinor: hostedMember.amountMinor,
        joinedOn: hostedMember.joinedOn,
        ledgerRev: hostedMember.ledgerRev,
        name: contact.name,
      })
      .from(hostedMember)
      .innerJoin(
        contact,
        and(eq(contact.accountId, scope.id), eq(contact.id, hostedMember.contactId)),
      )
      .where(
        and(
          eq(hostedMember.accountId, scope.id),
          planId ? eq(hostedMember.planId, planId) : undefined,
        ),
      )
      .orderBy(contact.name, hostedMember.id);

  type SeatRow = Awaited<ReturnType<typeof seats>>[number];
  const asSeat = ({ share, amountMinor, id, joinedOn }: SeatRow): Seat =>
    share === 'fixed'
      ? { id, joinedOn, share, amountMinor: amountMinor ?? 0 }
      : { id, joinedOn, share };

  async function receiptsFor(where: ReturnType<typeof and>, limit = 100): Promise<Receipt[]> {
    const rows = await db
      .select({
        id: contributionReceipt.id,
        memberId: contributionReceipt.memberId,
        amountMinor: contributionReceipt.amountMinor,
        currency: contributionReceipt.currency,
        receivedOn: contributionReceipt.receivedOn,
        method: contributionReceipt.method,
        note: contributionReceipt.note,
        voidedAt: contributionReceipt.voidedAt,
      })
      .from(contributionReceipt)
      .where(where)
      .orderBy(desc(contributionReceipt.receivedOn), desc(contributionReceipt.createdAt))
      .limit(limit);
    if (!rows.length) return [];
    const periods = await db
      .select({
        receiptId: receiptAllocation.receiptId,
        startsOn: receiptAllocation.startsOn,
        allocatedMinor: receiptAllocation.allocatedMinor,
      })
      .from(receiptAllocation)
      .where(
        and(
          eq(receiptAllocation.accountId, scope.id),
          inArray(
            receiptAllocation.receiptId,
            rows.map(({ id }) => id),
          ),
        ),
      )
      .orderBy(receiptAllocation.startsOn);
    return rows.map(({ voidedAt, ...row }) => ({
      ...row,
      voided: voidedAt !== null,
      periods: periods
        .filter(({ receiptId }) => receiptId === row.id)
        .map(({ startsOn, allocatedMinor }) => ({ startsOn, allocatedMinor })),
    }));
  }

  return {
    /** Standings and receipt history for one hosted plan. */
    async plan(planId: string, today: string) {
      const [[schedule], seatRows, allocationRows] = await db.batch([
        schedules(planId),
        seats(planId),
        liveAllocations(planId),
      ]);
      if (!schedule) return undefined;
      const allocations = byMember(allocationRows);
      const seatList = seatRows.map(asSeat);
      const standings = Object.fromEntries(
        seatRows
          .filter(({ share }) => share !== 'exempt')
          .map(({ id, joinedOn }) => {
            const { balances } = memberBalances(
              schedule,
              seatList,
              id,
              joinedOn,
              allocations.get(id) ?? new Map(),
              { end: dayAfter(today) },
            );
            return [id, contributionStanding(balances, today)];
          }),
      );
      const receipts = await receiptsFor(
        and(eq(contributionReceipt.accountId, scope.id), eq(contributionReceipt.planId, planId)),
      );
      return { today, standings, receipts };
    },

    /** Home: this month's outstanding and receipts, and who is overdue. */
    async overview(today: string, month: string) {
      const monthEnd = nextMonthStart(month);
      const [scheduleRows, seatRows, allocationRows, collectedRows] = await db.batch([
        schedules(),
        seats(),
        liveAllocations(),
        db
          .select({
            currency: contributionReceipt.currency,
            amountMinor: sql<number>`SUM(${contributionReceipt.amountMinor})`,
          })
          .from(contributionReceipt)
          .where(
            and(
              eq(contributionReceipt.accountId, scope.id),
              isNull(contributionReceipt.voidedAt),
              gte(contributionReceipt.receivedOn, `${month}-01`),
              lt(contributionReceipt.receivedOn, monthEnd),
            ),
          )
          .groupBy(contributionReceipt.currency),
      ]);
      const allocations = byMember(allocationRows);
      const owed = { VND: 0, USD: 0 };
      const collected = { VND: 0, USD: 0 };
      for (const { currency, amountMinor } of collectedRows) collected[currency] += amountMinor;
      const overdue = [];
      const plans: Record<string, ReturnType<typeof contributionStanding>['status'][]> = {};
      for (const schedule of scheduleRows) {
        const planSeats = seatRows.filter(({ planId }) => planId === schedule.planId);
        const seatList = planSeats.map(asSeat);
        const statuses: (typeof plans)[string] = [];
        for (const seat of planSeats) {
          if (seat.share === 'exempt') continue;
          const { balances } = memberBalances(
            schedule,
            seatList,
            seat.id,
            seat.joinedOn,
            allocations.get(seat.id) ?? new Map(),
            { end: monthEnd < dayAfter(today) ? dayAfter(today) : monthEnd },
          );
          const standing = contributionStanding(balances, today);
          statuses.push(standing.status);
          owed[schedule.currency] += outstandingBefore(balances, monthEnd);
          if (standing.status === 'overdue')
            overdue.push({
              planId: schedule.planId,
              planName: schedule.name,
              memberId: seat.id,
              name: seat.name,
              currency: schedule.currency,
              owedMinor: standing.owedMinor,
              overdueDays: standing.overdueDays,
            });
        }
        plans[schedule.planId] = statuses;
      }
      overdue.sort((a, b) => b.overdueDays - a.overdueDays || a.name.localeCompare(b.name, 'vi'));
      return { owed, collected, overdue, plans };
    },

    /** Preview or record one receipt against the oldest open periods. */
    async quote(planId: string, memberId: string, count: number, receivedMinor: number) {
      const [[schedule], seatRows, allocationRows] = await db.batch([
        schedules(planId),
        seats(planId),
        liveAllocations(planId),
      ]);
      const seat = seatRows.find(({ id }) => id === memberId);
      if (!schedule || !seat)
        return { ok: false, error: 'hosted_member_not_found', status: 404 } as const;
      if (seat.share === 'exempt')
        return { ok: false, error: 'hosted_member_exempt', status: 409 } as const;
      const allocated = allocations(byMember(allocationRows), memberId);
      const { balances, fixedOverBudgetMinor } = memberBalances(
        schedule,
        seatRows.map(asSeat),
        memberId,
        seat.joinedOn,
        allocated,
        { limit: allocated.size + count + 1 },
      );
      if (fixedOverBudgetMinor !== undefined)
        return {
          ok: false,
          error: 'fixed_over_budget',
          status: 409,
          fixedOverBudgetMinor,
        } as const;
      return {
        ok: true,
        schedule,
        seat,
        plan: planContributionReceipt(balances, { count, receivedMinor }),
        openPeriods: balances.filter(({ feeMinor, allocatedMinor }) => feeMinor > allocatedMinor)
          .length,
      } as const;
    },

    async record(planId: string, memberId: string, input: ReceiptInput) {
      const replay = await this.replay(input.idempotencyKey);
      if (replay) return { ok: true, receipt: replay, replayed: true } as const;
      const quoted = await this.quote(planId, memberId, input.count, input.receivedMinor);
      if (!quoted.ok) return quoted;
      const { schedule, seat, plan, openPeriods } = quoted;
      if (openPeriods < input.count)
        return { ok: false, error: 'periods_unavailable', status: 409, openPeriods } as const;
      if (plan.unallocatedMinor > 0)
        return {
          ok: false,
          error: 'excess_receipt',
          status: 409,
          maxMinor: input.receivedMinor - plan.unallocatedMinor,
        } as const;
      const receiptId = crypto.randomUUID();
      const nextRev = crypto.randomUUID();
      const ownedSeat = and(
        eq(hostedMember.accountId, scope.id),
        eq(hostedMember.planId, planId),
        eq(hostedMember.id, memberId),
      );
      const claim = db
        .update(hostedMember)
        .set({ ledgerRev: nextRev })
        .where(and(ownedSeat, sql`${hostedMember.ledgerRev} IS ${seat.ledgerRev}`));
      // Inserts only when this batch's own revision won the claim above.
      const receipt = db.insert(contributionReceipt).select(
        db
          .select({
            id: sql`${receiptId}`.as('id'),
            accountId: hostedMember.accountId,
            planId: hostedMember.planId,
            memberId: hostedMember.id,
            amountMinor: sql`${input.receivedMinor}`.as('amount_minor'),
            currency: sql`${schedule.currency}`.as('currency'),
            receivedOn: sql`${input.receivedOn}`.as('received_on'),
            method: sql`${input.method}`.as('method'),
            note: sql`${input.note || null}`.as('note'),
            idempotencyKey: sql`${input.idempotencyKey}`.as('idempotency_key'),
            createdAt: sql`${Date.now()}`.as('created_at'),
            voidedAt: sql`NULL`.as('voided_at'),
          })
          .from(hostedMember)
          .where(and(ownedSeat, eq(hostedMember.ledgerRev, nextRev))),
      );
      const parts = plan.periods
        .filter(({ allocatedMinor }) => allocatedMinor > 0)
        .map(({ startsOn, feeMinor, allocatedMinor }) =>
          db.insert(receiptAllocation).select(
            db
              .select({
                receiptId: contributionReceipt.id,
                accountId: contributionReceipt.accountId,
                memberId: contributionReceipt.memberId,
                startsOn: sql`${startsOn}`.as('starts_on'),
                feeMinor: sql`${feeMinor}`.as('fee_minor'),
                allocatedMinor: sql`${allocatedMinor}`.as('allocated_minor'),
              })
              .from(contributionReceipt)
              .where(
                and(
                  eq(contributionReceipt.accountId, scope.id),
                  eq(contributionReceipt.id, receiptId),
                ),
              ),
          ),
        );
      try {
        await db.batch([claim, receipt, ...parts]);
      } catch (error) {
        const raced = await this.replay(input.idempotencyKey);
        if (raced) return { ok: true, receipt: raced, replayed: true } as const;
        throw error;
      }
      const [saved] = await receiptsFor(
        and(eq(contributionReceipt.accountId, scope.id), eq(contributionReceipt.id, receiptId)),
        1,
      );
      if (!saved) return { ok: false, error: 'state_changed', status: 409 } as const;
      return { ok: true, receipt: saved, replayed: false } as const;
    },

    async replay(idempotencyKey: string) {
      const [receipt] = await receiptsFor(
        and(
          eq(contributionReceipt.accountId, scope.id),
          eq(contributionReceipt.idempotencyKey, idempotencyKey),
        ),
        1,
      );
      return receipt;
    },

    /** Void one receipt. Its allocations stop counting; the row stays in history. */
    async void(planId: string, receiptId: string) {
      const owned = and(
        eq(contributionReceipt.accountId, scope.id),
        eq(contributionReceipt.planId, planId),
        eq(contributionReceipt.id, receiptId),
      );
      const [, [voided]] = await db.batch([
        db
          .update(hostedMember)
          .set({ ledgerRev: crypto.randomUUID() })
          .where(
            and(
              eq(hostedMember.accountId, scope.id),
              eq(hostedMember.planId, planId),
              eq(
                hostedMember.id,
                db
                  .select({ memberId: contributionReceipt.memberId })
                  .from(contributionReceipt)
                  .where(and(owned, isNull(contributionReceipt.voidedAt))),
              ),
            ),
          ),
        db
          .update(contributionReceipt)
          .set({ voidedAt: Date.now() })
          .where(and(owned, isNull(contributionReceipt.voidedAt)))
          .returning({ memberId: contributionReceipt.memberId }),
      ]);
      if (voided) return voided;
      const [existing] = await receiptsFor(owned, 1);
      return existing ? 'already_voided' : 'receipt_not_found';
    },
  };
}

function allocations(map: Map<string, Allocations>, memberId: string): Allocations {
  return map.get(memberId) ?? new Map();
}
