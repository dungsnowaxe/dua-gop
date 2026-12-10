import { HealthResponseSchema } from '@duagop/shared';
import { Hono } from 'hono';
import { authRoutes } from './auth-routes.ts';
import { contactsRoutes } from './contacts-routes.ts';
import type { Env } from './env.ts';
import { hostingRoutes } from './hosting-routes.ts';
import { joinedPlansRoutes } from './joined-plans-routes.ts';
import { plansRoutes } from './plans-routes.ts';

export const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', async (c) => {
  await c.env.DB.prepare('SELECT 1').first();
  const payload = HealthResponseSchema.parse({
    ok: true,
    service: 'duagop',
    db: 'ok',
  });
  return c.json(payload);
});

app.route('/api', authRoutes);
app.route('/api', contactsRoutes);
app.route('/api', joinedPlansRoutes);
app.route('/api', plansRoutes);
app.route('/api', hostingRoutes);

// Reserved bank-feed webhook seam (post-v1, §8).
app.post('/hooks/bank/:provider/:integrationId', (c) => {
  return c.json({ error: 'bank_feed_not_enabled' }, 501);
});

export type AppType = typeof app;
