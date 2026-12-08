import { z } from 'zod';

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal('duagop'),
  db: z.literal('ok'),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
