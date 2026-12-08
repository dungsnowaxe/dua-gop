import { SELF } from 'cloudflare:test';
import { HealthResponseSchema } from '@duagop/shared';
import { describe, expect, test } from 'vitest';

describe('API worker', () => {
  test('GET /api/health returns ok and verifies D1 connectivity', async () => {
    const res = await SELF.fetch('https://duagop.lavenxsnow.com/api/health');
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(await res.json());
    expect(body).toEqual({ ok: true, service: 'duagop', db: 'ok' });
  });

  test('POST /hooks/bank/:provider/:integrationId returns 501 seam stub', async () => {
    const res = await SELF.fetch('https://duagop.lavenxsnow.com/hooks/bank/sepay/test-id', {
      method: 'POST',
    });
    expect(res.status).toBe(501);
  });
});
