import { workspaceLimit } from '@duagop/core';
import { JoinedPlanInputSchema } from '@duagop/shared';
import { Hono } from 'hono';
import { requireOwner, type OwnerEnv } from './account-scope.ts';
import { joinedPlansRepo } from './joined-plans-repo.ts';

export const joinedPlansRoutes = new Hono<OwnerEnv>();

joinedPlansRoutes.get('/joined-plans', requireOwner, async (c) => {
  return c.json(await joinedPlansRepo(c.env.DB, c.get('accountScope')).list());
});

joinedPlansRoutes.get('/joined-plans/:id', requireOwner, async (c) => {
  const plan = await joinedPlansRepo(c.env.DB, c.get('accountScope')).get(c.req.param('id'));
  return plan ? c.json(plan) : c.json({ error: 'joined_plan_not_found' }, 404);
});

joinedPlansRoutes.post('/joined-plans', requireOwner, async (c) => {
  const parsed = JoinedPlanInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_joined_plan' }, 400);
  const scope = c.get('accountScope');
  const repo = joinedPlansRepo(c.env.DB, scope);
  // A recipient from another workspace is simply not one of ours.
  if (!(await repo.recipientExists(parsed.data.recipientContactId))) {
    return c.json({ error: 'recipient_not_found' }, 404);
  }
  const limit = workspaceLimit({ plan: scope.plan, status: scope.planStatus }, 'plans');
  const plan = await repo.create(parsed.data, limit);
  return plan ? c.json(plan, 201) : c.json({ error: 'plan_limit', limit }, 409);
});

joinedPlansRoutes.put('/joined-plans/:id', requireOwner, async (c) => {
  const parsed = JoinedPlanInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_joined_plan' }, 400);
  const scope = c.get('accountScope');
  const repo = joinedPlansRepo(c.env.DB, scope);
  if (!(await repo.recipientExists(parsed.data.recipientContactId))) {
    return c.json({ error: 'recipient_not_found' }, 404);
  }
  const plan = await repo.update(c.req.param('id'), parsed.data);
  return plan ? c.json(plan) : c.json({ error: 'joined_plan_not_found' }, 404);
});

joinedPlansRoutes.delete('/joined-plans/:id', requireOwner, async (c) => {
  const plan = await joinedPlansRepo(c.env.DB, c.get('accountScope')).remove(c.req.param('id'));
  return plan ? c.body(null, 204) : c.json({ error: 'joined_plan_not_found' }, 404);
});
