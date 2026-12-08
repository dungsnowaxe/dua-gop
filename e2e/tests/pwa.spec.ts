import { expect } from '@playwright/test';
import { test } from '../worker-fixture.ts';

test('Chromium finds no installability errors in the branded standalone app', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors).toEqual([]);
});

test('the active service worker serves only the offline shell, never API, hooks or share responses', async ({
  page,
  context,
}) => {
  // Synthetic paths: the share and hook features have not shipped yet.
  const paths = ['/api/health', '/api/share/pwa-fixture', '/hooks/pwa-fixture', '/s/pwa-fixture'];
  const fetchPaths = () =>
    page.evaluate(
      async (paths) =>
        Promise.all(
          paths.map(async (path) => {
            try {
              return (await fetch(path)).status;
            } catch {
              return 'network-error';
            }
          }),
        ),
      paths,
    );

  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  expect(await fetchPaths()).toEqual([200, 404, 404, 200]);
  const share = await context.newPage();
  expect((await share.goto('/s/pwa-fixture'))?.status()).toBe(200);
  const cachedPaths = await page.evaluate(async () => {
    const entries = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    );
    return entries.flat().map(({ url }) => new URL(url).pathname);
  });
  expect(cachedPaths).toContain('/index.html');
  expect(cachedPaths.filter((path) => /^\/(api|hooks|s)(\/|$)/.test(path))).toEqual([]);

  await context.setOffline(true);
  expect(await fetchPaths()).toEqual(paths.map(() => 'network-error'));
  expect((await page.goto('/settings'))?.fromServiceWorker()).toBe(true);
  await expect(share.reload()).rejects.toThrow();
});
