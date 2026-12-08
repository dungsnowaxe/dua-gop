import { expect } from '@playwright/test';
import { test } from '../worker-fixture.ts';

test('serves the database health check from the local Worker', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.ok()).toBe(true);
  expect(await health.json()).toEqual({
    ok: true,
    service: 'duagop',
    db: 'ok',
  });
});
