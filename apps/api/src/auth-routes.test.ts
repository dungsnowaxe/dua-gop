import {
  applyD1Migrations,
  createExecutionContext,
  env,
  type D1Migration,
  waitOnExecutionContext,
} from 'cloudflare:test';
import type { CappedFeature, WorkspacePlan } from '@duagop/core';
import { GoogleSignInResponseSchema, type WorkspaceSession } from '@duagop/shared';
import { afterEach, beforeEach, describe, expect, expectTypeOf, test, vi } from 'vitest';
import { app } from './app.ts';
import type { Env } from './env.ts';

// Synthetic test bindings; the Worker never sees production credentials in this suite.
declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}

// The build's typecheck covers even domain values that /api/me does not emit yet.
type WirePlan = WorkspaceSession['workspacePlan'];
expectTypeOf<Pick<WirePlan, 'plan' | 'status'>>().toEqualTypeOf<WorkspacePlan>();
expectTypeOf<WirePlan['limits'][number]['feature']>().toEqualTypeOf<CappedFeature>();

const origin = 'https://duagop.test';
const bindings: Env = {
  DB: env.DB,
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: 'test-only-do-not-use-for-a-real-deployment-0001',
  GOOGLE_CLIENT_ID: 'google-fixture',
  GOOGLE_CLIENT_SECRET: 'google-fixture-secret',
  RESEND_API_KEY: 'resend-fixture',
  RESEND_FROM: 'Dưa Góp <login@example.test>',
  BOOTSTRAP_OWNER_EMAIL: 'owner@example.test',
};
const email = 'invited@example.test';
let outbox: URL[];

async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('cf-connecting-ip', '192.0.2.10');
  const ctx = createExecutionContext();
  const response = await app.fetch(
    new Request(new URL(path, origin), { ...init, headers }),
    bindings,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

function post(path: string, body: object, requestOrigin = origin) {
  return request(path, {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const askForLink = (address: string) => post('/api/auth/sign-in/magic-link', { email: address });
const confirm = (token: string | null) => post('/api/auth/magic-link/confirm', { token });

function issuedToken() {
  const [link] = outbox;
  if (!link) throw new Error('Expected one delivered email');
  expect(link.origin + link.pathname + link.search).toBe(`${origin}/signin/verify`);
  return new URLSearchParams(link.hash.slice(1)).get('token');
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  // Keep each scenario independent even if the worker pool reuses the D1 binding.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM account'),
    env.DB.prepare('DELETE FROM auth_user'),
    env.DB.prepare('DELETE FROM auth_verification'),
    env.DB.prepare('DELETE FROM signup_invite'),
    env.DB.prepare('DELETE FROM auth_rate_limit'),
    env.DB.prepare("UPDATE app_setting SET value = 'false' WHERE key = 'public_signup'"),
  ]);
  outbox = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url !== 'https://api.resend.com/emails' || typeof init.body !== 'string') {
      throw new Error('Unexpected network request');
    }
    const body: { text: string } = JSON.parse(init.body);
    outbox.push(new URL(body.text.split('\n\n')[1] ?? ''));
    return new Response(null, { status: 200 });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('owner sign-in', () => {
  test('invite-only requests look identical, and a withdrawn invite cannot create a user', async () => {
    await env.DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(email).run();
    const unknown = await askForLink('unknown@example.test');
    expect(unknown.status).toBe(200);
    expect(outbox).toHaveLength(0);
    const invited = await askForLink(email);
    expect(invited.status).toBe(200);
    expect(await invited.json()).toEqual(await unknown.json());
    expect(outbox).toHaveLength(1);

    const token = issuedToken();
    await env.DB.prepare('DELETE FROM signup_invite WHERE email = ?').bind(email).run();
    expect((await confirm(token)).status).toBe(400);
    expect(await env.DB.prepare('SELECT COUNT(*) AS total FROM auth_user').first('total')).toBe(0);
  });

  test('only one concurrent confirmation creates a session and provisions the invited owner', async () => {
    await env.DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(email).run();
    expect((await askForLink(' Invited@Example.test ')).status).toBe(200);
    const token = issuedToken();
    const raw = await request(`/api/auth/magic-link/verify?token=${token}`);
    expect(raw.status).toBe(404);
    const crossOrigin = await post('/api/auth/magic-link/confirm', { token }, 'https://other.test');
    expect(crossOrigin.status).toBe(403);

    const responses = await Promise.all([confirm(token), confirm(token)]);
    expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([204, 400]);
    const success = responses.find((response) => response.status === 204);
    const cookie = success?.headers.getSetCookie().find((value) => value.includes('session_token'));
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    if (!cookie) throw new Error('Missing session cookie');
    expect((await request('/api/me')).status).toBe(401);
    const profile = await request('/api/me', { headers: { cookie: cookie.split(';')[0] ?? '' } });
    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({ user: { email } });
    expect(await env.DB.prepare('SELECT COUNT(*) AS total FROM auth_session').first('total')).toBe(
      1,
    );
    expect(
      await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM account_member WHERE role = 'owner'",
      ).first('total'),
    ).toBe(1);
    expect(
      await env.DB.prepare('SELECT redeemed_at FROM signup_invite WHERE email = ?')
        .bind(email)
        .first('redeemed_at'),
    ).toEqual(expect.any(Number));
  });

  test.each([
    [14 * 60 + 59, 204],
    [15 * 60 + 1, 400],
  ])('confirms an unused link at age %i seconds with status %i', async (age, status) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const issuedAt = new Date('2026-06-01T12:00:00Z').getTime();
    vi.setSystemTime(issuedAt);
    await env.DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(email).run();
    expect((await askForLink(email)).status).toBe(200);
    const token = issuedToken();

    vi.setSystemTime(issuedAt + age * 1000);
    const response = await confirm(token);
    expect(response.status).toBe(status);
    if (status === 400) {
      expect(await response.json()).toEqual({ error: 'invalid_link' });
      expect(response.headers.has('Set-Cookie')).toBe(false);
    } else {
      expect(response.headers.get('Set-Cookie')).toContain('session_token');
    }
  });

  test.each([
    ['owner@example.test', false, 'pro', 'comped'],
    ['new@example.test', true, 'free', 'active'],
  ] as const)(
    'admits %s in the configured launch or public mode',
    async (address, isPublic, plan, status) => {
      if (isPublic)
        await env.DB.prepare(
          "UPDATE app_setting SET value = 'true' WHERE key = 'public_signup'",
        ).run();
      expect((await askForLink(address)).status).toBe(200);
      expect((await confirm(issuedToken())).status).toBe(204);
      expect(await env.DB.prepare('SELECT plan, plan_status FROM account').first()).toEqual({
        plan,
        plan_status: status,
      });
    },
  );

  test('returns the current workspace plan from the verified session, not a requested account', async () => {
    await env.DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(email).run();
    async function signIn(address: string) {
      outbox = [];
      expect((await askForLink(address)).status).toBe(200);
      const response = await confirm(issuedToken());
      expect(response.status).toBe(204);
      const cookie = response.headers
        .getSetCookie()
        .find((value) => value.includes('session_token'));
      if (!cookie) throw new Error('Missing session cookie');
      return { cookie: cookie.split(';')[0] ?? '' };
    }
    const owner = await signIn('owner@example.test');
    const invited = await signIn(email);
    const ownerProfile = await request('/api/me', { headers: owner });
    expect(ownerProfile.headers.get('cache-control')).toBe('no-store');
    const profile: { accountId: string; workspacePlan: unknown } = await ownerProfile.json();
    expect(profile.workspacePlan).toMatchObject({ plan: 'pro', status: 'comped' });
    const path = `/api/me?accountId=${profile.accountId}`;
    expect((await request(path)).status).toBe(401);
    const free = await request(path, { headers: invited });
    expect(free.status).toBe(200);
    expect(await free.json()).toMatchObject({
      workspacePlan: { plan: 'free', status: 'active' },
    });
    await env.DB.prepare("UPDATE account SET plan = 'free', plan_status = 'active' WHERE id = ?")
      .bind(profile.accountId)
      .run();
    const updated = await request('/api/me', { headers: owner });
    expect(await updated.json()).toMatchObject({
      workspacePlan: { plan: 'free', status: 'active' },
    });
  });

  test('starts Google OAuth with the Worker callback', async () => {
    const response = await post('/api/auth/sign-in/social', {});
    expect(response.status).toBe(200);
    const result = GoogleSignInResponseSchema.parse(await response.json());
    const redirect = new URL(result.url);
    expect(redirect.origin).toBe('https://accounts.google.com');
    expect(redirect.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/callback/google`);
    expect(redirect.searchParams.get('state')).toBeTruthy();
  });
});
