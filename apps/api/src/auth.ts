import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { magicLink } from 'better-auth/plugins/magic-link';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { z } from 'zod';
import * as authSchema from './db/auth-schema.ts';
import { account, accountMember, appSetting, signupInvite } from './db/schema.ts';
import type { Env } from './env.ts';
import { sendMail } from './send-mail.ts';

const authOrigin = z
  .url()
  .transform((url) => new URL(url))
  .refine(
    (url) =>
      url.href === `${url.origin}/` &&
      !url.username &&
      !url.password &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))),
  );

const optionalBinding = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const authBindings = z.object({
  BETTER_AUTH_URL: authOrigin,
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: optionalBinding,
  GOOGLE_CLIENT_SECRET: optionalBinding,
  RESEND_API_KEY: optionalBinding,
  RESEND_FROM: optionalBinding,
  BOOTSTRAP_OWNER_EMAIL: optionalBinding
    .transform((value) => value?.toLowerCase())
    .pipe(z.email().optional()),
});

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function createAuth(env: Env, executionCtx?: Pick<ExecutionContext, 'waitUntil'>) {
  const parsed = authBindings.safeParse(env);
  if (!parsed.success) return null;
  const config = parsed.data;
  const origin = config.BETTER_AUTH_URL.origin;
  const db = drizzle(env.DB);

  async function canSignUp(email: string) {
    if (email === config.BOOTSTRAP_OWNER_EMAIL) return true;
    const [setting, invite] = await db.batch([
      db
        .select({ value: appSetting.value })
        .from(appSetting)
        .where(eq(appSetting.key, 'public_signup'))
        .limit(1),
      db
        .select({ email: signupInvite.email })
        .from(signupInvite)
        .where(and(eq(signupInvite.email, email), isNull(signupInvite.redeemedAt)))
        .limit(1),
    ]);
    return setting[0]?.value === 'true' || invite.length > 0;
  }

  async function ensureOwnerAccount(user: { id: string; email: string; name: string }) {
    // Stable across the create hook, /api/me retries and concurrent requests.
    const accountId = `acct_${user.id}`;
    const email = normalizeEmail(user.email);
    const bootstrap = email === config.BOOTSTRAP_OWNER_EMAIL;
    await db.batch([
      db
        .insert(account)
        .values({
          id: accountId,
          name: user.name.trim() || 'Dưa Góp',
          ...(bootstrap ? { plan: 'pro', planStatus: 'comped' } : {}),
        })
        .onConflictDoNothing({ target: account.id }),
      db
        .insert(accountMember)
        .values({ accountId, userId: user.id, role: 'owner' })
        .onConflictDoNothing({ target: [accountMember.accountId, accountMember.userId] }),
      db
        .update(signupInvite)
        .set({ redeemedAt: Date.now() })
        .where(and(eq(signupInvite.email, email), isNull(signupInvite.redeemedAt))),
    ]);
    return accountId;
  }

  async function readOwnerPlan(user: { id: string; email: string; name: string }) {
    const accountId = await ensureOwnerAccount(user);
    const [workspace] = await db
      .select({ plan: account.plan, status: account.planStatus })
      .from(account)
      .innerJoin(accountMember, eq(accountMember.accountId, account.id))
      .where(
        and(
          eq(account.id, accountId),
          eq(accountMember.userId, user.id),
          eq(accountMember.role, 'owner'),
        ),
      )
      .limit(1);
    return workspace && { accountId, workspace };
  }

  const auth = betterAuth({
    baseURL: origin,
    secret: config.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'sqlite', schema: authSchema }),
    user: { modelName: 'auth_user' },
    account: { modelName: 'auth_identity' },
    session: { modelName: 'auth_session' },
    verification: { modelName: 'auth_verification' },
    rateLimit: { enabled: true, storage: 'database', modelName: 'auth_rate_limit' },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    logger: { disabled: true },
    socialProviders:
      config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: config.GOOGLE_CLIENT_ID,
              clientSecret: config.GOOGLE_CLIENT_SECRET,
              prompt: 'select_account',
            },
          }
        : {},
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/magic-link') return;
        const email = z.email().safeParse(ctx.body?.email);
        if (!email.success) return;
        const [existing] = await db
          .select({ id: authSchema.auth_user.id })
          .from(authSchema.auth_user)
          .where(eq(authSchema.auth_user.email, email.data))
          .limit(1);
        if (!existing && !(await canSignUp(email.data))) return ctx.json({ status: true });
      }),
    },
    onAPIError: { errorURL: new URL('/signin', origin).href },
    databaseHooks: {
      user: {
        create: {
          async before(user) {
            const email = normalizeEmail(user.email);
            return user.emailVerified && (await canSignUp(email))
              ? { data: { ...user, email } }
              : false;
          },
          async after(user) {
            await ensureOwnerAccount(user);
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 900,
        storeToken: 'hashed',
        async sendMagicLink({ email, token }) {
          if (!config.RESEND_API_KEY || !config.RESEND_FROM) return;
          const address = normalizeEmail(email);
          const link = new URL('/signin/verify', origin);
          link.hash = new URLSearchParams({ token }).toString();
          const delivery = sendMail(
            { apiKey: config.RESEND_API_KEY, from: config.RESEND_FROM },
            {
              to: address,
              subject: 'Liên kết đăng nhập Dưa Góp',
              text: `Mở liên kết và xác nhận để đăng nhập Dưa Góp. Liên kết dùng trong 15 phút.\n\n${link.href}`,
            },
          ).catch(() => console.warn('Magic-link delivery failed'));
          if (executionCtx) executionCtx.waitUntil(delivery);
          else await delivery;
        },
      }),
    ],
  });

  return {
    auth,
    origin,
    readOwnerPlan,
    emailConfigured: Boolean(config.RESEND_API_KEY && config.RESEND_FROM),
  };
}
