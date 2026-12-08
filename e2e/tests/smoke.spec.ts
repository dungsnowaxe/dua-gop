import { expect, test } from '@playwright/test';

test('serves the Solid SPA and /api/health from the single Worker', async ({ page, request }) => {
  const health = await request.get('/api/health');
  expect(health.ok()).toBe(true);
  expect(await health.json()).toEqual({
    ok: true,
    service: 'duagop',
    db: 'ok',
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dưa Góp' })).toBeVisible();
  await expect(page.getByText('52.000đ')).toBeVisible();

  const button = page.getByRole('button', { name: 'Clicks: 0' });
  await button.click();
  await expect(page.getByRole('button', { name: 'Clicks: 1' })).toBeVisible();
});
