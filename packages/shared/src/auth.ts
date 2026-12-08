import { z } from 'zod';

export const MagicLinkEmailSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const GoogleSignInResponseSchema = z.object({ url: z.url() });

export const WorkspaceSessionSchema = z.object({
  accountId: z.string().min(1),
  user: z.object({ id: z.string(), name: z.string(), email: z.email() }),
});
export type WorkspaceSession = z.infer<typeof WorkspaceSessionSchema>;
