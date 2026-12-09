import type { ContactInput } from '@duagop/shared';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { AccountScope } from './account-scope.ts';
import { account, contact } from './db/schema.ts';

const fields = { id: contact.id, name: contact.name };

export function contactsRepo(binding: D1Database, scope: AccountScope) {
  const db = drizzle(binding);
  const owned = eq(contact.accountId, scope.id);
  return {
    list: () =>
      db.select(fields).from(contact).where(owned).orderBy(contact.name, contact.id).all(),
    create(input: ContactInput, limit: number | null) {
      // The count and insert are one SQLite write, even across Worker isolates.
      const withinLimit = sql`(${limit} is null or (select count(*) from ${contact} where ${owned}) < ${limit})`;
      const row = db
        .select({
          id: sql`${crypto.randomUUID()}`.as('contact_id'),
          accountId: account.id,
          name: sql`${input.name}`.as('name'),
        })
        .from(account)
        .where(and(eq(account.id, scope.id), withinLimit));
      return db.insert(contact).select(row).returning(fields).get();
    },
  };
}
