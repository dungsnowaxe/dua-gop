import { workspaceLimit, type CappedFeature } from '@duagop/core';
import { MagicLinkEmailSchema, WorkspaceSessionSchema } from '@duagop/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { createAuth } from './auth.ts';
import type { Env } from './env.ts';

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'no-referrer');
  await next();
});

const tokenInput = z.object({ token: z.string().regex(/^[A-Za-z]{32}$/) });

function authRequest(request: Request, origin: string, path: string, body: object) {
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  return new Request(new URL(`/api/auth/${path}`, origin), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

authRoutes.post('/auth/sign-in/magic-link', async (c) => {
  const settings = createAuth(c.env, c.executionCtx);
  if (!settings?.emailConfigured) return c.json({ error: 'auth_unavailable' }, 503);
  if (c.req.header('origin') !== settings.origin) return c.json({ error: 'invalid_origin' }, 403);
  const parsed = MagicLinkEmailSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_email' }, 400);
  return settings.auth.handler(
    authRequest(c.req.raw, settings.origin, 'sign-in/magic-link', parsed.data),
  );
});

authRoutes.post('/auth/sign-in/social', async (c) => {
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  if (c.req.header('origin') !== settings.origin) return c.json({ error: 'invalid_origin' }, 403);
  return settings.auth.handler(
    authRequest(c.req.raw, settings.origin, 'sign-in/social', {
      provider: 'google',
      callbackURL: '/',
      errorCallbackURL: '/signin',
    }),
  );
});

authRoutes.post('/auth/magic-link/confirm', async (c) => {
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  if (c.req.header('origin') !== settings.origin) return c.json({ error: 'invalid_origin' }, 403);
  const parsed = tokenInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_link' }, 400);

  // The consuming GET is internal only. Email previews or navigations cannot redeem a link.
  const verify = new URL('/api/auth/magic-link/verify', settings.origin);
  verify.searchParams.set('token', parsed.data.token);
  const response = await settings.auth.handler(new Request(verify, { headers: c.req.raw.headers }));
  if (response.status === 429) return c.json({ error: 'rate_limited' }, 429);
  if (response.status >= 500) return c.json({ error: 'auth_unavailable' }, 503);
  if (!response.ok) return c.json({ error: 'invalid_link' }, 400);

  // The provider also returns the session token in JSON. Only forward its HttpOnly cookies.
  for (const cookie of response.headers.getSetCookie())
    c.header('Set-Cookie', cookie, { append: true });
  return c.body(null, 204);
});

authRoutes.get('/auth/callback/google', async (c) => {
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  return settings.auth.handler(c.req.raw);
});

authRoutes.post('/auth/sign-out', async (c) => {
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  if (c.req.header('origin') !== settings.origin) return c.json({ error: 'invalid_origin' }, 403);
  return settings.auth.handler(c.req.raw);
});

// Add each feature in the same slice that ships its create flow and enforces its cap.
const liveCappedFeatures: readonly CappedFeature[] = [];

authRoutes.get('/me', async (c) => {
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  const session = await settings.auth.api.getSession({ headers: c.req.raw.headers });
  if (!session?.user.emailVerified) return c.json({ error: 'unauthorized' }, 401);
  const owner = await settings.readOwnerPlan(session.user);
  if (!owner) return c.json({ error: 'unauthorized' }, 401);
  return c.json(
    WorkspaceSessionSchema.parse({
      accountId: owner.accountId,
      workspacePlan: {
        ...owner.workspace,
        limits: liveCappedFeatures.map((feature) => ({
          feature,
          max: workspaceLimit(owner.workspace, feature),
        })),
      },
      user: { id: session.user.id, name: session.user.name, email: session.user.email },
    }),
  );
});
