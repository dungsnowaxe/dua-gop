import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Page } from '@playwright/test';
import { createTestHarness, experimental_readRawConfig, type TestHarnessOptions } from 'wrangler';

const apiDir = fileURLToPath(new URL('../apps/api/', import.meta.url));
export const ownerEmail = 'owner@example.test';
export const invitedEmail = 'invited@example.test';

type LocalWorker = { origin: string; outbox: Map<string, string> };

export async function requestSignInLink(page: Page, worker: LocalWorker, email: string) {
  await page.goto('/');
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.getByRole('button', { name: 'Gửi link đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: 'Xem hộp thư nhé' })).toBeVisible();
  await expect.poll(() => worker.outbox.get(email)).toContain('/signin/verify#token=');
  const link = worker.outbox.get(email);
  if (!link) throw new Error('Email fixture did not receive a link');
  return link;
}

export const test = base.extend<{ worker: LocalWorker }>({
  // Playwright requires fixture dependencies to use a destructuring pattern.
  // eslint-disable-next-line no-empty-pattern
  worker: async ({}, use) => {
    // An inline config in an empty directory keeps local .dev.vars/.env out of this run.
    const root = await mkdtemp(join(tmpdir(), 'duagop-e2e-'));
    const { rawConfig } = experimental_readRawConfig({ config: join(apiDir, 'wrangler.jsonc') });
    const options = (origin: string): TestHarnessOptions => ({
      root,
      workers: [
        {
          config: {
            ...rawConfig,
            name: 'duagop-e2e',
            main: resolve(apiDir, rawConfig.main ?? 'src/index.ts'),
            assets: rawConfig.assets && {
              ...rawConfig.assets,
              directory: resolve(apiDir, rawConfig.assets.directory ?? '../web/dist/client'),
            },
            d1_databases: [
              { binding: 'DB', database_id: 'e2e', migrations_dir: join(apiDir, 'migrations') },
            ],
            vars: {
              BETTER_AUTH_URL: origin,
              BETTER_AUTH_SECRET: 'e2e-only-not-for-deployment-synthetic-0001',
              GOOGLE_CLIENT_ID: 'google-e2e-fixture',
              GOOGLE_CLIENT_SECRET: 'google-e2e-fixture-secret',
              RESEND_API_KEY: 'resend-e2e-fixture',
              RESEND_FROM: 'login@example.test',
              BOOTSTRAP_OWNER_EMAIL: ownerEmail,
            },
          },
        },
      ],
    });
    const server = createTestHarness(options('http://127.0.0.1'));
    const outbox = new Map<string, string>();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      if (input === 'https://api.resend.com/emails' && init?.method === 'POST') {
        const mail = (await new Response(init.body).json()) as { to: [string]; text: string };
        outbox.set(mail.to[0], mail.text.match(/https?:\/\/\S+/)?.[0] ?? '');
        return new Response(null, { status: 200 });
      }
      const target = new URL(input instanceof Request ? input.url : input);
      if (
        target.hostname !== '127.0.0.1' &&
        target.hostname !== 'localhost' &&
        target.hostname !== '[::1]'
      ) {
        throw new Error('Unexpected external request in the Worker test');
      }
      return originalFetch(input, init);
    };
    try {
      const { url } = await server.listen();
      await server.update(options(url.origin));
      const worker = server.getWorker();
      await worker.applyD1Migrations('DB');
      const { DB } = await worker.getEnv();
      await DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(invitedEmail).run();
      await use({ origin: url.origin, outbox });
    } finally {
      globalThis.fetch = originalFetch;
      try {
        await server.close();
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    }
  },
  baseURL: async ({ worker }, use) => {
    await use(worker.origin);
  },
});
