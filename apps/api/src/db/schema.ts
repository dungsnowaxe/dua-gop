import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Application-wide settings (e.g. `public_signup`), stored in D1 so toggling
 * requires no redeploy. Business tables are added starting in M0/M1.
 */
export const appSetting = sqliteTable('app_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});
