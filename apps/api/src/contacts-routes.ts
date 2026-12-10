import { workspaceLimit } from '@duagop/core';
import { ContactInputSchema } from '@duagop/shared';
import { Hono } from 'hono';
import { requireOwner, type OwnerEnv } from './account-scope.ts';
import { contactsRepo } from './contacts-repo.ts';

export const contactsRoutes = new Hono<OwnerEnv>();

contactsRoutes.get('/contacts', requireOwner, async (c) => {
  return c.json(await contactsRepo(c.env.DB, c.get('accountScope')).list());
});

contactsRoutes.post('/contacts', requireOwner, async (c) => {
  const parsed = ContactInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_contact' }, 400);
  const scope = c.get('accountScope');
  const limit = workspaceLimit({ plan: scope.plan, status: scope.planStatus }, 'people');
  const contact = await contactsRepo(c.env.DB, scope).create(parsed.data, limit);
  return contact ? c.json(contact, 201) : c.json({ error: 'contact_limit', limit }, 409);
});
