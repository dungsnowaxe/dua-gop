import {
  applyD1Migrations,
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { app } from './app.ts';
import type { Env } from './env.ts';

const origin = 'https://duagop.test';
const bootstrap = 'owner@example.test';
const invited = 'invited@example.test';
const plan = {
  name: 'Nhạc',
  amountMinor: 52000,
  currency: 'VND',
  intervalMonths: 1,
  renewalAnchor: '2024-01-31',
  paymentMethod: 'Thẻ Visa',
};
const bindings: Env = {
  DB: env.DB,
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: 'test-only-for-local-workerd-0123456789',
  BOOTSTRAP_OWNER_EMAIL: bootstrap,
  RESEND_API_KEY: 'resend-fixture',
  RESEND_FROM: 'login@example.test',
};

const unscopedStatements: string[] = [];
const observedDB = new Proxy(env.DB, {
  get(target, key) {
    if (key === 'prepare')
      return (sql: string) => {
        const query = sql.replaceAll('"', '');
        if (
          /\b(subscription|joined_plan|contact|contribution_receipt|receipt_allocation)\b/i.test(
            query,
          ) &&
          !/\bwhere\b[^;]*\baccount_id\s*=\s*\?/i.test(query)
        ) {
          unscopedStatements.push(sql);
        }
        return target.prepare(sql);
      };
    const value: unknown = Reflect.get(target, key);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

async function request(
  path: string,
  {
    method = 'GET',
    cookie = '',
    body,
    from = origin,
  }: {
    method?: string;
    cookie?: string;
    body?: object;
    from?: string;
  } = {},
) {
  const ctx = createExecutionContext();
  const response = await app.fetch(
    new Request(`${origin}/api${path}`, {
      method,
      headers: {
        cookie,
        origin: from,
        'content-type': 'application/json',
        'cf-connecting-ip': '192.0.2.12',
      },
      body: body && JSON.stringify(body),
    }),
    { ...bindings, DB: observedDB },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

async function signIn(email: string) {
  let token: string | null = null;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url !== 'https://api.resend.com/emails' || typeof init.body !== 'string') {
      throw new Error('Unexpected test network request');
    }
    const mail: { text: string } = JSON.parse(init.body);
    const link = new URL(mail.text.split('\n\n')[1] ?? '');
    token = new URLSearchParams(link.hash.slice(1)).get('token');
    return new Response(null, { status: 200 });
  });
  try {
    expect(
      (await request('/auth/sign-in/magic-link', { method: 'POST', body: { email } })).status,
    ).toBe(200);
    const response = await request('/auth/magic-link/confirm', { method: 'POST', body: { token } });
    expect(response.status).toBe(204);
    const cookie = response.headers
      .getSetCookie()
      .find((value) => value.includes('session_token'))
      ?.split(';')[0];
    if (!cookie) throw new Error('Expected a session cookie');
    const profile = await request('/me', { cookie });
    expect(profile.status).toBe(200);
    const { accountId }: { accountId: string } = await profile.json();
    return { cookie, accountId };
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM account'),
    env.DB.prepare('DELETE FROM auth_user'),
    env.DB.prepare('DELETE FROM auth_verification'),
    env.DB.prepare('DELETE FROM signup_invite'),
    env.DB.prepare('DELETE FROM auth_rate_limit'),
    env.DB.prepare('INSERT INTO signup_invite (email) VALUES (?)').bind(invited),
  ]);
});

afterEach(() => {
  expect(unscopedStatements.splice(0)).toEqual([]);
});

test('tenant business tables have a required, leading indexed account_id', async () => {
  // Platform and identity tables do not store tenant business data.
  const platformTables = [
    'account',
    'account_member',
    'app_setting',
    'signup_invite',
    'd1_migrations',
  ];
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_schema WHERE type = 'table'",
  ).all<{ name: string }>();
  const tables = results.filter(
    ({ name }) => !/^(auth_|sqlite_|_cf_)/.test(name) && !platformTables.includes(name),
  );
  expect(tables).toContainEqual({ name: 'subscription' });
  for (const { name } of tables) {
    const column = await env.DB.prepare(
      `SELECT "notnull" FROM pragma_table_info(?) WHERE name = 'account_id'`,
    )
      .bind(name)
      .first('notnull');
    expect(column, `${name}.account_id`).toBe(1);
    const leadingIndex = await env.DB.prepare(`SELECT 1 AS found FROM pragma_index_list(?) AS idx
      JOIN pragma_index_info(idx.name) AS col WHERE col.seqno = 0 AND col.name = 'account_id' AND idx.partial = 0`)
      .bind(name)
      .first('found');
    expect(leadingIndex, `${name} account index`).toBe(1);
  }
});

const add = (cookie: string) => request('/plans', { method: 'POST', cookie, body: plan });

test('Free admits exactly 20 plans, even for concurrent creates and with another workspace in use', async () => {
  const free = await signIn(invited);
  const other = await signIn(bootstrap);
  expect((await add(other.cookie)).status).toBe(201);
  for (let i = 0; i < 19; i++) expect((await add(free.cookie)).status).toBe(201);
  const contenders = await Promise.all([add(free.cookie), add(free.cookie)]);
  expect(contenders.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
  expect(await contenders.find(({ status }) => status === 409)?.json()).toEqual({
    error: 'plan_limit',
    limit: 20,
  });
});

test.each([
  ['active', 201],
  ['comped', 201],
  ['past_due', 409],
  ['canceled', 409],
] as const)('allows or denies a 21st plan for Pro status %s', async (status, expected) => {
  const pro = await signIn(bootstrap);
  await env.DB.prepare('UPDATE account SET plan_status = ? WHERE id = ?')
    .bind(status, pro.accountId)
    .run();
  for (let i = 0; i < 20; i++) expect((await add(pro.cookie)).status).toBe(201);
  expect((await add(pro.cookie)).status).toBe(expected);
});

test('one owner can manage a personal plan; the other workspace cannot read or mutate it', async () => {
  const a = await signIn(bootstrap);
  const b = await signIn(invited);
  expect((await request('/plans')).status).toBe(401);
  expect((await request('/home')).status).toBe(401);
  expect(
    (await request('/plans', { ...a, method: 'POST', body: plan, from: 'https://other.test' }))
      .status,
  ).toBe(403);
  expect(
    (
      await request('/plans', {
        ...a,
        method: 'POST',
        body: { ...plan, renewalAnchor: '2025-02-29' },
      })
    ).status,
  ).toBe(400);

  const added = await request('/plans', {
    ...a,
    method: 'POST',
    body: { ...plan, accountId: b.accountId },
  });
  expect(added.status).toBe(201);
  const { id }: { id: string } = await added.json();
  const path = `/plans/${id}`;
  const updated = {
    ...plan,
    name: 'Video',
    amountMinor: 1999,
    currency: 'USD',
    intervalMonths: 3,
    renewalAnchor: '2025-02-28',
    paymentMethod: 'PayPal',
  };

  const theirPlan = await request('/plans', {
    ...b,
    method: 'POST',
    body: { ...plan, name: 'Gói khác' },
  });
  expect(theirPlan.status).toBe(201);
  expect(await (await request('/plans', a)).json()).toEqual([{ id, ...plan }]);
  expect(await (await request('/plans', b)).json()).toEqual([
    { id: expect.any(String), ...plan, name: 'Gói khác' },
  ]);
  expect(await (await request('/home', b)).json()).toMatchObject({
    totals: { VND: 52000, USD: 0 },
    plans: [{ name: 'Gói khác' }],
  });
  expect(await (await request('/home', a)).json()).toMatchObject({
    totals: { VND: 52000, USD: 0 },
    plans: [{ id }],
  });
  expect((await request(path, b)).status).toBe(404);
  expect((await request(path, { ...b, method: 'PUT', body: updated })).status).toBe(404);
  expect((await request(path, { ...b, method: 'DELETE' })).status).toBe(404);
  expect(await (await request(path, a)).json()).toEqual({ id, ...plan });
  expect((await request(path, { ...a, method: 'PUT', body: updated })).status).toBe(200);
  expect(await (await request(path, a)).json()).toEqual({ id, ...updated });
  expect((await request(path, { ...a, method: 'DELETE' })).status).toBe(204);
  expect((await request(path, a)).status).toBe(404);
});

test('creating a hosted plan stores its collection schedule in the same operation', async () => {
  const owner = await signIn(bootstrap);
  const hosting = { collectionAnchor: '2024-02-15', cadence: 'monthly' };
  const created = await request('/plans', { ...owner, method: 'POST', body: { ...plan, hosting } });
  expect(created.status).toBe(201);
  const { id }: { id: string } = await created.json();
  expect(await (await request('/plans', owner)).json()).toMatchObject([
    { id, hostedStatus: 'active' },
  ]);
  expect(
    await (await request(`/plans/${id}/hosting?from=2024-02-01&to=2024-03-01`, owner)).json(),
  ).toMatchObject(hosting);
});

test('a hosted plan reuses only workspace contacts and preserves past dues when paused', async () => {
  const owner = await signIn(bootstrap);
  const other = await signIn(invited);
  const { id }: { id: string } = await (await add(owner.cookie)).json();
  const { id: contactId }: { id: string } = await (await addContact(owner.cookie)).json();
  const { id: otherContactId }: { id: string } = await (await addContact(other.cookie)).json();
  const path = `/plans/${id}/hosting`;
  const start = { method: 'POST', body: { collectionAnchor: '2024-02-15', cadence: 'monthly' } };
  expect((await request(path, { ...other, ...start })).status).toBe(404);
  expect((await request(path, { ...owner, ...start })).status).toBe(201);
  const seat = { share: 'equal', joinedOn: '2024-02-16' };
  expect(
    (
      await request(`${path}/members`, {
        ...owner,
        method: 'POST',
        body: { ...seat, contactId: otherContactId },
      })
    ).status,
  ).toBe(404);
  const added = await request(`${path}/members`, {
    ...owner,
    method: 'POST',
    body: { ...seat, contactId },
  });
  expect(added.status).toBe(201);
  const { id: memberId }: { id: string } = await added.json();
  const history = `${path}?from=2024-03-01&to=2024-04-01`;
  expect((await request(history, other)).status).toBe(404);
  const preview = `${path}/members/${memberId}/receipt-preview?count=2&receivedMinor=40000`;
  expect((await request(preview, other)).status).toBe(404);
  const projection = await request(preview, owner);
  expect(projection.status).toBe(200);
  expect(await projection.json()).toMatchObject({
    periods: [
      { startsOn: '2024-03-15', feeMinor: 26000, allocatedMinor: 26000, remainingMinor: 0 },
      { startsOn: '2024-04-15', feeMinor: 26000, allocatedMinor: 14000, remainingMinor: 12000 },
    ],
    paidThrough: '2024-04-14',
    nextDue: '2024-04-15',
  });
  expect(
    (await request(`${path}/stop`, { ...owner, method: 'POST', body: { status: 'paused' } }))
      .status,
  ).toBe(200);
  expect(await (await request(history, owner)).json()).toMatchObject({
    status: 'paused',
    members: [{ id: memberId, contact: { id: contactId, name: 'Chị Lan' } }],
    periods: [
      {
        startsOn: '2024-03-15',
        providerStartsOn: '2024-02-29',
        hostMinor: 26000,
        dues: { [memberId]: 26000 },
      },
    ],
  });
  expect(
    await (await request(`${path}?from=2099-01-01&to=2099-02-01`, owner)).json(),
  ).toMatchObject({ periods: [] });
  expect((await request(`/plans/${id}`, { ...owner, method: 'DELETE' })).status).toBe(409);
});

test('concurrent fixed monthly seats cannot exceed the provider-cycle budget', async () => {
  const owner = await signIn(bootstrap);
  const created = await request('/plans', {
    ...owner,
    method: 'POST',
    body: { ...plan, amountMinor: 120000, intervalMonths: 3 },
  });
  const { id }: { id: string } = await created.json();
  const path = `/plans/${id}/hosting`;
  expect(
    (
      await request(path, {
        ...owner,
        method: 'POST',
        body: { collectionAnchor: '2024-02-15', cadence: 'monthly' },
      })
    ).status,
  ).toBe(201);
  const { id: firstContact }: { id: string } = await (await addContact(owner.cookie)).json();
  const { id: secondContact }: { id: string } = await (
    await addContact(owner.cookie, 'Bạn Hà')
  ).json();
  const addFixed = (contactId: string) =>
    request(`${path}/members`, {
      ...owner,
      method: 'POST',
      body: { contactId, share: 'fixed', amountMinor: 25000, joinedOn: '2024-01-01' },
    });
  const contenders = await Promise.all([addFixed(firstContact), addFixed(secondContact)]);
  expect(contenders.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
  expect(await contenders.find(({ status }) => status === 409)?.json()).toEqual({
    error: 'fixed_over_budget',
    fixedOverBudgetMinor: 30000,
  });
});

const contact = { name: 'Chị Lan' };
const joined = {
  name: 'Netflix nhà chị Lan',
  amountMinor: 52000,
  currency: 'VND' as const,
  intervalMonths: 1,
  dueAnchor: '2024-01-31',
  recipientContactId: '',
};

const addContact = (cookie: string, name = contact.name) =>
  request('/contacts', { method: 'POST', cookie, body: { name } });

async function addJoined(cookie: string, body: object, recipientId: string) {
  return request('/joined-plans', {
    method: 'POST',
    cookie,
    body: { ...body, recipientContactId: recipientId },
  });
}

test('Free admits exactly 30 contacts per workspace, kept private from other tenants', async () => {
  const free = await signIn(invited);
  const other = await signIn(bootstrap);
  expect((await addContact(other.cookie)).status).toBe(201);
  for (let i = 0; i < 29; i++) expect((await addContact(free.cookie, `Bạn ${i}`)).status).toBe(201);
  const contenders = await Promise.all([addContact(free.cookie), addContact(free.cookie)]);
  expect(contenders.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
  expect(await contenders.find(({ status }) => status === 409)?.json()).toEqual({
    error: 'contact_limit',
    limit: 30,
  });
  expect((await addContact(free.cookie)).status).toBe(409);
  expect(await (await request('/contacts', free)).json()).toHaveLength(30);
  expect(await (await request('/contacts', other)).json()).toEqual([
    { id: expect.any(String), name: 'Chị Lan' },
  ]);
  expect((await addContact(free.cookie, '   ')).status).toBe(400);
  // At the contact cap, an existing recipient can still be selected: the cap
  // blocks new contacts, not joined plans that reuse them.
  const contacts = (await (await request('/contacts', free)).json()) as { id: string }[];
  const recipientId = contacts[0]?.id;
  expect(recipientId).toBeDefined();
  expect((await addJoined(free.cookie, joined, recipientId!)).status).toBe(201);
});

test('comped Pro workspaces are not capped on contacts', async () => {
  const pro = await signIn(bootstrap);
  await env.DB.prepare('UPDATE account SET plan = ?, plan_status = ? WHERE id = ?')
    .bind('pro', 'comped', pro.accountId)
    .run();
  for (let i = 0; i < 31; i++) expect((await addContact(pro.cookie, `Bạn ${i}`)).status).toBe(201);
});

test('joined plans keep a scoped recipient and show expected dues on Home by currency', async () => {
  const a = await signIn(bootstrap);
  const b = await signIn(invited);
  const recipient = await addContact(a.cookie);
  expect(recipient.status).toBe(201);
  const { id: recipientId }: { id: string } = await recipient.json();
  const theirs = await addJoined(b.cookie, joined, recipientId);
  expect(theirs.status).toBe(404);
  expect(await theirs.json()).toEqual({ error: 'recipient_not_found' });

  expect((await addJoined(a.cookie, { ...joined, intervalMonths: 0 }, recipientId)).status).toBe(
    400,
  );
  const created = await addJoined(a.cookie, joined, recipientId);
  expect(created.status).toBe(201);
  const createdPlan = (await created.json()) as { id: string } & Record<string, unknown>;
  const { id: planId } = createdPlan;
  expect(createdPlan).toEqual({
    ...joined,
    recipientContactId: recipientId,
    id: planId,
    recipient: { id: recipientId, name: 'Chị Lan' },
  });
  const path = `/joined-plans/${planId}`;
  expect(await (await request('/joined-plans', a)).json()).toEqual([
    {
      id: planId,
      ...joined,
      recipientContactId: recipientId,
      recipient: { id: recipientId, name: 'Chị Lan' },
    },
  ]);
  expect(await (await request('/joined-plans', b)).json()).toEqual([]);
  expect(await (await request(path, b)).json()).toEqual({ error: 'joined_plan_not_found' });
  expect(await (await request('/home', b)).json()).toMatchObject({
    totals: { VND: 0, USD: 0 },
    joinedPlans: [],
  });

  const usd = await addJoined(
    a.cookie,
    {
      ...joined,
      name: 'Plex',
      currency: 'USD',
      amountMinor: 1999,
      intervalMonths: 1,
      dueAnchor: '2024-01-15',
    },
    recipientId,
  );
  expect(usd.status).toBe(201);
  const home = await request('/home', a);
  expect(await home.json()).toMatchObject({
    totals: { VND: 52000, USD: 1999 },
    plans: [],
    joinedPlans: [
      { id: planId, name: 'Netflix nhà chị Lan', recipient: { name: 'Chị Lan' } },
      { name: 'Plex', recipient: { name: 'Chị Lan' } },
    ],
  });

  const updated = {
    ...joined,
    name: 'Netflix nhóm chị Lan',
    amountMinor: 60000,
    intervalMonths: 3,
    dueAnchor: '2024-02-28',
    recipientContactId: recipientId,
  };
  expect((await request(path, { ...b, method: 'PUT', body: updated })).status).toBe(404);
  expect((await request(path, { ...a, method: 'PUT', body: updated })).status).toBe(200);
  expect(await (await request(path, a)).json()).toMatchObject(updated);
  expect((await request(path, { ...b, method: 'DELETE' })).status).toBe(404);
  expect((await request(path, { ...a, method: 'DELETE' })).status).toBe(204);
  expect((await request(path, a)).status).toBe(404);
});

test('joined plans share the Free 20-plan cap with hosted plans, without a contact cap', async () => {
  const free = await signIn(invited);
  for (let i = 0; i < 10; i++) expect((await add(free.cookie)).status).toBe(201);
  const { id: recipientId }: { id: string } = await (await addContact(free.cookie)).json();
  for (let i = 0; i < 10; i++) {
    expect(
      (await addJoined(free.cookie, { ...joined, name: `Gói góp ${i}` }, recipientId)).status,
    ).toBe(201);
  }
  const blocked = await addJoined(free.cookie, joined, recipientId);
  expect(blocked.status).toBe(409);
  expect(await blocked.json()).toEqual({ error: 'plan_limit', limit: 20 });
  expect((await add(free.cookie)).status).toBe(409);
});

function monthStart(date: string, offset: number) {
  const [year = 0, month = 1] = date.split('-').map(Number);
  const index = year * 12 + month - 1 + offset;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
}

function dayBefore(date: string) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() - 1);
  return utc.toISOString().slice(0, 10);
}

async function hostedLedger(owner: { cookie: string }) {
  const { today }: { today: string } = await (await request('/home', owner)).json();
  const anchor = monthStart(today, -2);
  const created = await request('/plans', {
    ...owner,
    method: 'POST',
    body: {
      ...plan,
      amountMinor: 104000,
      renewalAnchor: anchor,
      hosting: { collectionAnchor: anchor, cadence: 'monthly' },
    },
  });
  const { id }: { id: string } = await created.json();
  const { id: contactId }: { id: string } = await (await addContact(owner.cookie)).json();
  const member = await request(`/plans/${id}/hosting/members`, {
    ...owner,
    method: 'POST',
    body: { contactId, share: 'equal', joinedOn: anchor },
  });
  const { id: memberId }: { id: string } = await member.json();
  const receipt = (body: object) =>
    request(`/plans/${id}/hosting/members/${memberId}/receipts`, {
      ...owner,
      method: 'POST',
      body: {
        count: 2,
        receivedMinor: 80000,
        receivedOn: today,
        method: 'vietqr',
        idempotencyKey: crypto.randomUUID(),
        ...body,
      },
    });
  return { id, memberId, today, anchor, receipt };
}

test('a short receipt settles the oldest period and leaves the rest due', async () => {
  const owner = await signIn(bootstrap);
  const other = await signIn(invited);
  const { id, memberId, today, anchor, receipt } = await hostedLedger(owner);
  const second = monthStart(today, -1);
  const preview = await request(
    `/plans/${id}/hosting/members/${memberId}/receipt-preview?count=2&receivedMinor=80000`,
    owner,
  );
  expect(await preview.json()).toMatchObject({
    periods: [
      { startsOn: anchor, allocatedMinor: 52000, remainingMinor: 0 },
      { startsOn: second, allocatedMinor: 28000, remainingMinor: 24000 },
    ],
    nextDue: second,
  });
  expect(
    (
      await request(`/plans/${id}/hosting/members/${memberId}/receipts`, {
        ...other,
        method: 'POST',
        body: {
          count: 1,
          receivedMinor: 1,
          receivedOn: today,
          method: 'cash',
          idempotencyKey: crypto.randomUUID(),
        },
      })
    ).status,
  ).toBe(404);
  const idempotencyKey = crypto.randomUUID();
  const created = await receipt({ idempotencyKey });
  expect(created.status).toBe(201);
  const result: { receipt: { id: string }; standing: object } = await created.json();
  expect(result).toMatchObject({
    receipt: {
      amountMinor: 80000,
      voided: false,
      periods: [
        { startsOn: anchor, allocatedMinor: 52000 },
        { startsOn: second, allocatedMinor: 28000 },
      ],
    },
    standing: {
      paidThrough: dayBefore(second),
      nextDue: second,
      owedMinor: 24000 + 52000,
      status: 'overdue',
    },
  });
  const replay = await receipt({ idempotencyKey });
  expect(replay.status).toBe(200);
  expect(await replay.json()).toMatchObject({ receipt: { id: result.receipt.id } });
  const ledger: { receipts: unknown[] } = await (
    await request(`/plans/${id}/hosting/ledger`, owner)
  ).json();
  expect(ledger).toMatchObject({ standings: { [memberId]: { owedMinor: 76000 } } });
  expect(ledger.receipts).toHaveLength(1);
  expect((await request(`/plans/${id}/hosting/ledger`, other)).status).toBe(404);

  // The next receipt starts at the open balance, not a fresh period.
  const next = await receipt({ count: 1, receivedMinor: 24000 });
  expect(await next.json()).toMatchObject({
    receipt: { periods: [{ startsOn: second, allocatedMinor: 24000 }] },
    standing: { paidThrough: dayBefore(monthStart(today, 0)), owedMinor: 52000 },
  });
  const excess = await receipt({ count: 1, receivedMinor: 52001 });
  expect(excess.status).toBe(409);
  expect(await excess.json()).toEqual({ error: 'excess_receipt', maxMinor: 52000 });
  expect((await receipt({ receivedOn: '2999-01-01' })).status).toBe(400);
});

test('concurrent receipts for the same periods apply once, and a void reopens them', async () => {
  const owner = await signIn(bootstrap);
  const other = await signIn(invited);
  const { id, memberId, anchor, receipt } = await hostedLedger(owner);
  const outcomes = await Promise.all([
    receipt({ count: 1, receivedMinor: 52000 }),
    receipt({ count: 1, receivedMinor: 52000 }),
  ]);
  expect(outcomes.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
  const ledger: { receipts: { id: string }[] } = await (
    await request(`/plans/${id}/hosting/ledger`, owner)
  ).json();
  expect(ledger.receipts).toHaveLength(1);
  const receiptId = ledger.receipts[0]?.id;
  const path = `/plans/${id}/hosting/receipts/${receiptId}/void`;
  expect((await request(path, { ...other, method: 'POST' })).status).toBe(404);
  expect((await request(path, { ...owner, method: 'POST' })).status).toBe(200);
  expect((await request(path, { ...owner, method: 'POST' })).status).toBe(409);
  const reopened = await (await request(`/plans/${id}/hosting/ledger`, owner)).json();
  expect(reopened).toMatchObject({
    standings: { [memberId]: { paidThrough: null, nextDue: anchor, owedMinor: 156000 } },
    receipts: [{ id: receiptId, voided: true }],
  });
});

test('Home lists overdue contributors and this month’s outstanding and receipts', async () => {
  const owner = await signIn(bootstrap);
  const { id, memberId, today, receipt } = await hostedLedger(owner);
  expect((await receipt({ count: 1, receivedMinor: 52000 })).status).toBe(201);
  const home: { collection: { overdue: { overdueDays: number }[] } } = await (
    await request('/home', owner)
  ).json();
  expect(home.collection).toMatchObject({
    owed: { VND: 104000, USD: 0 },
    collected: { VND: 52000, USD: 0 },
    overdue: [{ planId: id, memberId, name: 'Chị Lan', currency: 'VND', owedMinor: 104000 }],
    plans: { [id]: ['overdue'] },
  });
  expect(home.collection.overdue[0]?.overdueDays).toBeGreaterThan(27);
  const other = await signIn(invited);
  const empty: { collection: unknown } = await (await request('/home', other)).json();
  expect(empty.collection).toEqual({
    owed: { VND: 0, USD: 0 },
    collected: { VND: 0, USD: 0 },
    overdue: [],
    plans: {},
  });
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
