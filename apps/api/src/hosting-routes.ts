import { collectionPeriods, providerMonth } from '@duagop/core';
import {
  CollectionWindowSchema,
  HostedMemberInputSchema,
  HostingInputSchema,
  ReceiptInputSchema,
  ReceiptPreviewInputSchema,
  StopHostingInputSchema,
} from '@duagop/shared';
import { Hono } from 'hono';
import { requireOwner, type OwnerEnv } from './account-scope.ts';
import { hostingRepo } from './hosting-repo.ts';
import { ledgerRepo } from './ledger-repo.ts';

export const hostingRoutes = new Hono<OwnerEnv>();

hostingRoutes.get('/plans/:id/hosting', requireOwner, async (c) => {
  const range = CollectionWindowSchema.safeParse(c.req.query());
  if (!range.success) return c.json({ error: 'invalid_collection_window' }, 400);
  const detail = await hostingRepo(c.env.DB, c.get('accountScope'), c.req.param('id')).detail();
  if (!detail) return c.json({ error: 'hosting_not_found' }, 404);
  const { from, to } = range.data;
  return c.json({ ...detail, periods: collectionPeriods(detail, detail.members, from, to) });
});

hostingRoutes.get(
  '/plans/:id/hosting/members/:memberId/receipt-preview',
  requireOwner,
  async (c) => {
    const parsed = ReceiptPreviewInputSchema.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: 'invalid_receipt_preview' }, 400);
    const { count, receivedMinor } = parsed.data;
    const quoted = await ledgerRepo(c.env.DB, c.get('accountScope')).quote(
      c.req.param('id'),
      c.req.param('memberId'),
      count,
      receivedMinor,
    );
    if (!quoted.ok) {
      const { status, ok: _, ...payload } = quoted;
      return c.json(payload, status);
    }
    return c.json({
      currency: quoted.schedule.currency,
      openPeriods: quoted.openPeriods,
      ...quoted.plan,
    });
  },
);

hostingRoutes.get('/plans/:id/hosting/ledger', requireOwner, async (c) => {
  const scope = c.get('accountScope');
  const { today } = providerMonth([], new Date(), scope.timezone);
  const ledger = await ledgerRepo(c.env.DB, scope).plan(c.req.param('id'), today);
  return ledger ? c.json(ledger) : c.json({ error: 'hosting_not_found' }, 404);
});

hostingRoutes.post('/plans/:id/hosting/members/:memberId/receipts', requireOwner, async (c) => {
  const parsed = ReceiptInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_receipt' }, 400);
  const scope = c.get('accountScope');
  const { today } = providerMonth([], new Date(), scope.timezone);
  if (parsed.data.receivedOn > today) return c.json({ error: 'receipt_in_future' }, 400);
  const repo = ledgerRepo(c.env.DB, scope);
  const planId = c.req.param('id');
  const memberId = c.req.param('memberId');
  const outcome = await repo.record(planId, memberId, parsed.data);
  if (!outcome.ok) {
    const { status, ok: _, ...payload } = outcome;
    return c.json(payload, status);
  }
  const ledger = await repo.plan(planId, today);
  const standing = ledger?.standings[outcome.receipt.memberId];
  return c.json({ receipt: outcome.receipt, standing }, outcome.replayed ? 200 : 201);
});

hostingRoutes.post('/plans/:id/hosting/receipts/:receiptId/void', requireOwner, async (c) => {
  const result = await ledgerRepo(c.env.DB, c.get('accountScope')).void(
    c.req.param('id'),
    c.req.param('receiptId'),
  );
  if (result === 'receipt_not_found') return c.json({ error: result }, 404);
  if (result === 'already_voided') return c.json({ error: result }, 409);
  return c.json(result);
});

hostingRoutes.post('/plans/:id/hosting', requireOwner, async (c) => {
  const parsed = HostingInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_hosting' }, 400);
  const result = await hostingRepo(c.env.DB, c.get('accountScope'), c.req.param('id')).start(
    parsed.data,
  );
  if (result === 'plan_not_found') return c.json({ error: result }, 404);
  if (result === 'already_hosted') return c.json({ error: result }, 409);
  return c.json(parsed.data, 201);
});

hostingRoutes.post('/plans/:id/hosting/members', requireOwner, async (c) => {
  const parsed = HostedMemberInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_hosted_member' }, 400);
  const outcome = await hostingRepo(c.env.DB, c.get('accountScope'), c.req.param('id')).addMember(
    parsed.data,
  );
  if (outcome.result) return c.json(outcome.result, 201);
  const { status, ...payload } = outcome;
  return c.json(payload, status);
});

hostingRoutes.post('/plans/:id/hosting/stop', requireOwner, async (c) => {
  const parsed = StopHostingInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_hosting_status' }, 400);
  const scope = c.get('accountScope');
  const { today } = providerMonth([], new Date(), scope.timezone);
  const result = await hostingRepo(c.env.DB, scope, c.req.param('id')).stop(
    parsed.data.status,
    today,
  );
  if (result === 'hosting_not_found') return c.json({ error: result }, 404);
  if (result === 'hosting_stopped') return c.json({ error: result }, 409);
  return c.json(result);
});
