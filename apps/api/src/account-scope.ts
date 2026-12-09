import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { createMiddleware } from 'hono/factory';
import { createAuth } from './auth.ts';
import { account, accountMember } from './db/schema.ts';
import type { Env } from './env.ts';

declare const ownerScope: unique symbol;

export type AccountScope = Pick<
  typeof account.$inferSelect,
  'id' | 'timezone' | 'plan' | 'planStatus'
> & {
  readonly [ownerScope]: true;
};

export type OwnerEnv = { Bindings: Env; Variables: { accountScope: AccountScope } };

export const requireOwner = createMiddleware<OwnerEnv>(async (c, next) => {
  c.header('Cache-Control', 'no-store');
  const settings = createAuth(c.env);
  if (!settings) return c.json({ error: 'auth_unavailable' }, 503);
  if (c.req.method !== 'GET' && c.req.header('origin') !== settings.origin) {
    return c.json({ error: 'invalid_origin' }, 403);
  }
  const session = await settings.auth.api.getSession({ headers: c.req.raw.headers });
  if (!session?.user.emailVerified) return c.json({ error: 'unauthorized' }, 401);

  const [workspace] = await drizzle(c.env.DB)
    .select({
      id: account.id,
      timezone: account.timezone,
      plan: account.plan,
      planStatus: account.planStatus,
    })
    .from(accountMember)
    .innerJoin(account, eq(accountMember.accountId, account.id))
    .where(and(eq(accountMember.userId, session.user.id), eq(accountMember.role, 'owner')))
    .limit(1);
  if (!workspace) return c.json({ error: 'workspace_unavailable' }, 403);
  c.set('accountScope', workspace as AccountScope);
  await next();
});
