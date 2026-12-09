import { expect } from '@playwright/test';
import { invitedEmail, ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

const greeting = (email: string) => `Chào ${email.split('@')[0]}`;

test('eligible and unknown emails get the same sign-in instructions', async ({ page, worker }) => {
  await page.goto('/');
  await page.getByLabel('Email đăng nhập').fill(ownerEmail);
  await page.getByRole('button', { name: 'Gửi link đăng nhập' }).click();
  const instructions = 'Nếu email này có quyền truy cập, bạn sẽ nhận được liên kết đăng nhập.';
  await expect(page.getByText(instructions, { exact: true })).toBeVisible();
  await expect.poll(() => worker.outbox.get(ownerEmail)).toContain('/signin/verify#token=');

  await page.getByRole('button', { name: 'Dùng email khác' }).click();
  await page.getByLabel('Email đăng nhập').fill('unknown@example.test');
  await page.getByRole('button', { name: 'Gửi link đăng nhập' }).click();
  await expect(page.getByText(instructions, { exact: true })).toBeVisible();
});

test('confirmation opens the correct workspace and plan, and sign-out ends access', async ({
  page,
  browser,
  worker,
  viewport,
  isMobile,
  hasTouch,
  deviceScaleFactor,
}) => {
  const owner = await browser.newPage({
    baseURL: worker.origin,
    viewport,
    isMobile,
    hasTouch,
    deviceScaleFactor,
  });
  try {
    const link = await requestSignInLink(page, worker, invitedEmail);
    await page.goto(link);
    await expect(page.getByRole('button', { name: 'Xác nhận đăng nhập' })).toBeVisible();
    expect((await page.request.get('/api/me')).status()).toBe(401);
    await page.reload();
    await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
    await expect(page).toHaveURL(`${worker.origin}/`);
    await expect(page.getByRole('heading', { name: /^Chào / })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: greeting(invitedEmail), exact: true }),
    ).toBeVisible();
    const invited = await page.request.get('/api/me');
    expect(invited.ok()).toBe(true);
    const workspace = (await invited.json()) as { accountId: string };
    expect(workspace.accountId).toBeTruthy();

    await owner.goto(await requestSignInLink(owner, worker, ownerEmail));
    await owner.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
    await expect(
      owner.getByRole('heading', { name: greeting(ownerEmail), exact: true }),
    ).toBeVisible();
    await expect(
      owner.getByRole('heading', { name: greeting(invitedEmail), exact: true }),
    ).toHaveCount(0);
    const other = await owner.request.get('/api/me');
    expect(other.ok()).toBe(true);
    const otherWorkspace = (await other.json()) as { accountId: string };
    expect(otherWorkspace.accountId).toBeTruthy();
    expect(otherWorkspace.accountId).not.toBe(workspace.accountId);

    await page.getByRole('link', { name: 'Cài đặt' }).click();
    await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
    await expect(page.getByText('Free', { exact: true })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Giới hạn workspace' })).toHaveCount(0);

    await owner.getByRole('link', { name: 'Cài đặt' }).click();
    await expect(owner.getByText('Pro · được tặng', { exact: true })).toBeVisible();
    await owner.context().setOffline(true);
    await owner.reload();
    await expect(owner.getByRole('alert')).toBeVisible();
    await expect(owner.getByText('Pro · được tặng', { exact: true })).toHaveCount(0);
    await owner.context().setOffline(false);

    await page.getByRole('link', { name: 'Trang chủ' }).click();
    await page.reload();
    await expect(
      page.getByRole('heading', { name: greeting(invitedEmail), exact: true }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Cài đặt' }).click();
    await expect(page.getByText(invitedEmail, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
    expect((await page.request.get('/api/me')).status()).toBe(401);
    expect((await owner.request.get('/api/me')).ok()).toBe(true);
    await expect(page.getByText('Free', { exact: true })).toHaveCount(0);

    await page.goto(link);
    await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
    await expect(
      page.getByRole('heading', { name: 'Link đã hết hạn hoặc đã được dùng' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Xin link mới' }).click();
    await expect(page.getByLabel('Email đăng nhập')).toBeVisible();
  } finally {
    await owner.close();
  }
});

test('confirmation uses the newest link after a same-document fragment change', async ({
  page,
  worker,
}) => {
  const first = await requestSignInLink(page, worker, invitedEmail);
  const latest = await requestSignInLink(page, worker, ownerEmail);
  await page.goto(first);
  const confirm = page.getByRole('button', { name: 'Xác nhận đăng nhập' });
  await expect(confirm).toBeVisible();

  await page.goto(new URL('#invalid', first).href);
  await expect(page.getByRole('link', { name: 'Xin link mới' })).toBeVisible();

  await page.goto(latest);
  await confirm.click();
  await expect(
    page.getByRole('heading', { name: greeting(ownerEmail), exact: true }),
  ).toBeVisible();
});

test('signed-in navigation never returns to the sign-in screen', async ({ page, worker }) => {
  await page.goto(await requestSignInLink(page, worker, ownerEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: /^Chào / })).toBeVisible();

  await page.evaluate(() => {
    document.body.dataset.sawSignIn = 'false';
    const observer = new MutationObserver(() => {
      const text = document.body.innerText;
      if (/Đang kiểm tra (phiên đăng nhập|gói workspace)|Gửi link đăng nhập/.test(text)) {
        document.body.dataset.sawSignIn = 'true';
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  await page.getByRole('link', { name: 'Các gói' }).click();
  await expect(page.getByRole('heading', { name: 'Các gói', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Cài đặt' }).click();
  await expect(page.getByText('Pro · được tặng', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  await expect(page.getByRole('heading', { name: /^Chào / })).toBeVisible();
  // Missing also fails: a full document reload discards the observation.
  expect(await page.locator('body').getAttribute('data-saw-sign-in')).toBe('false');
});

test('a workspace tab rechecks the owner when it regains focus', async ({
  page,
  context,
  worker,
}) => {
  await page.goto(await requestSignInLink(page, worker, invitedEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await expect(
    page.getByRole('heading', { name: greeting(invitedEmail), exact: true }),
  ).toBeVisible();

  const otherTab = await context.newPage();
  await otherTab.goto('/settings');
  await otherTab.getByRole('button', { name: 'Đăng xuất' }).click();
  await otherTab.goto(await requestSignInLink(otherTab, worker, ownerEmail));
  await otherTab.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await expect(
    otherTab.getByRole('heading', { name: greeting(ownerEmail), exact: true }),
  ).toBeVisible();

  // Headless Chromium can keep both tabs focused; dispatch the lifecycle event explicitly.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(
    page.getByRole('heading', { name: greeting(ownerEmail), exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: greeting(invitedEmail), exact: true }),
  ).toHaveCount(0);
});

test('Google sign-in hands off to Google and a declined callback returns to sign-in', async ({
  page,
  worker,
}) => {
  await page.route('https://accounts.google.com/**', async (route) => {
    const google = new URL(route.request().url());
    const callback = new URL('/api/auth/callback/google', worker.origin);
    expect(google.searchParams.get('redirect_uri')).toBe(callback.href);
    const state = google.searchParams.get('state');
    expect(state).toBeTruthy();
    callback.search = new URLSearchParams({
      error: 'access_denied',
      state: state ?? '',
    }).toString();
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/signin\?error=/);
  await expect(page.getByRole('alert')).toContainText('Chưa đăng nhập được bằng Google');
  await expect(page.getByLabel('Email đăng nhập')).toBeVisible();
});
