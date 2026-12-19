import { providerMonth, workspaceLimit } from '@duagop/core';
import { PlanCreateSchema, PlanInputSchema } from '@duagop/shared';
import { Hono } from 'hono';
import { requireOwner, type OwnerEnv } from './account-scope.ts';
import { joinedPlansRepo } from './joined-plans-repo.ts';
import { ledgerRepo } from './ledger-repo.ts';
import { plansRepo } from './plans-repo.ts';

export const plansRoutes = new Hono<OwnerEnv>();

plansRoutes.get('/home', requireOwner, async (c) => {
  const scope = c.get('accountScope');
  const now = new Date();
  const { today, month } = providerMonth([], now, scope.timezone);
  const [plans, joinedPlans, collection] = await Promise.all([
    plansRepo(c.env.DB, scope).list(),
    joinedPlansRepo(c.env.DB, scope).list(),
    ledgerRepo(c.env.DB, scope).overview(today, month),
  ]);
  // Expected dues use the same clamped civil-date recurrence as provider
  // renewals, summed per currency without conversion.
  const hosted = providerMonth(plans, now, scope.timezone);
  const dues = providerMonth(
    joinedPlans.map(({ dueAnchor, ...plan }) => ({ ...plan, renewalAnchor: dueAnchor })),
    now,
    scope.timezone,
  );
  return c.json({
    ...hosted,
    totals: { VND: hosted.totals.VND + dues.totals.VND, USD: hosted.totals.USD + dues.totals.USD },
    plans,
    joinedPlans,
    collection,
  });
});

plansRoutes.get('/plans', requireOwner, async (c) => {
  return c.json(await plansRepo(c.env.DB, c.get('accountScope')).list());
});

plansRoutes.get('/plans/:id', requireOwner, async (c) => {
  const plan = await plansRepo(c.env.DB, c.get('accountScope')).get(c.req.param('id'));
  return plan ? c.json(plan) : c.json({ error: 'plan_not_found' }, 404);
});

plansRoutes.post('/plans', requireOwner, async (c) => {
  const parsed = PlanCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_plan' }, 400);
  const scope = c.get('accountScope');
  const limit = workspaceLimit({ plan: scope.plan, status: scope.planStatus }, 'plans');
  const plan = await plansRepo(c.env.DB, scope).create(parsed.data, limit);
  return plan ? c.json(plan, 201) : c.json({ error: 'plan_limit', limit }, 409);
});

plansRoutes.put('/plans/:id', requireOwner, async (c) => {
  const parsed = PlanInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_plan' }, 400);
  const repo = plansRepo(c.env.DB, c.get('accountScope'));
  const id = c.req.param('id');
  const plan = await repo.update(id, parsed.data);
  if (plan) return c.json(plan);
  return (await repo.get(id))
    ? c.json({ error: 'hosted_schedule_locked' }, 409)
    : c.json({ error: 'plan_not_found' }, 404);
});

plansRoutes.delete('/plans/:id', requireOwner, async (c) => {
  const repo = plansRepo(c.env.DB, c.get('accountScope'));
  const id = c.req.param('id');
  if (await repo.removePersonal(id)) return c.body(null, 204);
  return (await repo.get(id))
    ? c.json({ error: 'hosted_plan_cannot_be_deleted' }, 409)
    : c.json({ error: 'plan_not_found' }, 404);
});
