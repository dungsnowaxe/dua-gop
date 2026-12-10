import { collectionPeriods, providerMonth, type CollectionSeat } from '@duagop/core';
import {
  CollectionWindowSchema,
  HostedMemberInputSchema,
  HostingInputSchema,
  StopHostingInputSchema,
} from '@duagop/shared';
import { Hono } from 'hono';
import { requireOwner, type OwnerEnv } from './account-scope.ts';
import { hostingRepo } from './hosting-repo.ts';

export const hostingRoutes = new Hono<OwnerEnv>();

hostingRoutes.get('/plans/:id/hosting', requireOwner, async (c) => {
  const range = CollectionWindowSchema.safeParse(c.req.query());
  if (!range.success) return c.json({ error: 'invalid_collection_window' }, 400);
  const detail = await hostingRepo(c.env.DB, c.get('accountScope'), c.req.param('id')).detail();
  if (!detail) return c.json({ error: 'hosting_not_found' }, 404);
  const seats = detail.members.map(({ id, joinedOn, share, amountMinor }): CollectionSeat =>
    share === 'fixed'
      ? { id, joinedOn, share, amountMinor: amountMinor! }
      : { id, joinedOn, share },
  );
  const { from, to } = range.data;
  return c.json({ ...detail, periods: collectionPeriods(detail, seats, from, to) });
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
