import { expect } from '@playwright/test';
import { ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

const plans = [
  { name: 'Netflix Premium', amountMinor: 260_000, currency: 'VND', inDays: 6 },
  { name: 'ChatGPT Plus', amountMinor: 2_000, currency: 'USD', inDays: 14 },
  { name: 'iCloud+ 2TB', amountMinor: 249_000, currency: 'VND', inDays: 17 },
  { name: 'Spotify Family', amountMinor: 89_000, currency: 'VND', inDays: 11 },
  { name: 'YouTube Premium Family', amountMinor: 35_800, currency: 'VND', inDays: 1 },
  { name: 'Cursor Pro', amountMinor: 2_000, currency: 'USD', inDays: 20 },
];

test('captures empty and populated Home at the wireframe widths', async ({
  page,
  worker,
  isMobile,
}, info) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(await requestSignInLink(page, worker, ownerEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: 'Bát còn trống' })).toBeVisible();
  await page.screenshot({
    path: info.outputPath('wireframe-home-empty.png'),
    scale: 'css',
    animations: 'disabled',
  });

  // Build representative data through the same authenticated API the SPA uses.
  // Only track plans that ship today; don't simulate unimplemented collection balances.
  const home = await page.request.get('/api/home');
  expect(home.ok()).toBe(true);
  const { today } = (await home.json()) as { today: string };
  for (const { inDays, ...plan } of plans) {
    const date = new Date(`${today}T00:00:00Z`);
    const endOfMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
    date.setUTCDate(Math.min(date.getUTCDate() + inDays, endOfMonth.getUTCDate()));
    const response = await page.request.post('/api/plans', {
      headers: { Origin: worker.origin },
      data: {
        ...plan,
        intervalMonths: 1,
        renewalAnchor: date.toISOString().slice(0, 10),
        paymentMethod: 'Thẻ Visa',
      },
    });
    expect(response.status()).toBe(201);
  }

  await page.reload();
  const list = page.getByRole('region', { name: 'Các gói' });
  const total = page.getByRole('region', { name: 'Tháng này mình trả' });
  const nav = page.getByRole('navigation', { name: 'Không gian làm việc' });
  await expect(list.getByRole('link', { name: 'Netflix Premium' })).toBeVisible();
  await expect(list.getByRole('listitem').first()).toContainText('Netflix Premium');
  await expect(list.getByRole('link', { name: 'ChatGPT Plus' })).toBeVisible();
  await expect(total).toContainText('633.800đ');
  await expect(total).toContainText('$40');
  const collections = page.getByRole('region', { name: 'Còn phải thu' });
  const status = page.getByText('Chưa theo dõi khoản góp.', { exact: true });
  const agenda = page.getByRole('region', { name: '30 ngày tới' });
  await expect(collections).toContainText('Chưa có sổ góp');
  await expect(agenda.getByRole('link', { name: 'Netflix Premium' })).toContainText('Gia hạn');
  await expect(list.getByRole('link', { name: 'Netflix Premium' })).toContainText(
    /Gia hạn \d{2}\/\d{2}/,
  );
  await page.screenshot({
    path: info.outputPath('wireframe-home-populated.png'),
    scale: 'css',
    animations: 'disabled',
  });

  // Responsive ordering from the comps. Keep these relative, not pixel snapshots.
  const bounds = (element: Element) => ({
    top: element.getBoundingClientRect().top,
    left: element.getBoundingClientRect().left,
    width: element.getBoundingClientRect().width,
  });
  const [
    listPosition,
    totalPosition,
    navPosition,
    collectionsPosition,
    statusPosition,
    agendaPosition,
  ] = await Promise.all([
    list.evaluate(bounds),
    total.evaluate(bounds),
    nav.evaluate(bounds),
    collections.evaluate(bounds),
    status.evaluate(bounds),
    agenda.evaluate(bounds),
  ]);
  expect(statusPosition.top).toBeLessThan(listPosition.top);
  if (isMobile) {
    const greeting = page.getByRole('heading', { name: /^Chào / });
    // Mobile Home starts with the greeting, not a standalone bar for account actions.
    expect((await greeting.evaluate(bounds)).top).toBeLessThan(48);
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeHidden();
    expect(statusPosition.top).toBeLessThan(totalPosition.top);
    expect(Math.abs(totalPosition.top - collectionsPosition.top)).toBeLessThan(2);
    expect(totalPosition.left).toBeLessThan(collectionsPosition.left);
    expect(collectionsPosition.top).toBeLessThan(listPosition.top);
    const add = page.getByRole('button', { name: 'Thêm gói', exact: true });
    const circle = await add.evaluate((el) => el.getBoundingClientRect().toJSON());
    expect(circle.left).toBeGreaterThan(navPosition.left + navPosition.width);
    expect(circle.height).toBe(circle.width);
    expect(844 - circle.bottom).toBeGreaterThanOrEqual(8);
    expect(844 - circle.bottom).toBeLessThan(32);
    for (const name of ['Trang chủ', 'Các gói', 'Cài đặt']) {
      await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
      await expect(nav.getByText(name, { exact: true })).toBeHidden();
    }
    await page.evaluate(() => window.scrollBy(0, 350));
    expect((await nav.evaluate(bounds)).top).toBe(navPosition.top);
    await nav.getByRole('link', { name: 'Các gói' }).click();
    await expect(nav.getByRole('link', { name: 'Các gói' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  } else {
    expect(navPosition.left).toBeLessThan(listPosition.left);
    expect(totalPosition.left).toBeGreaterThan(listPosition.left);
    expect(Math.abs(totalPosition.left - collectionsPosition.left)).toBeLessThan(2);
    expect(collectionsPosition.top).toBeGreaterThan(totalPosition.top);
    expect(agendaPosition.top).toBeGreaterThan(collectionsPosition.top);
    expect(listPosition.width / agendaPosition.width).toBeGreaterThan(1.6);
    expect(listPosition.width / agendaPosition.width).toBeLessThan(1.9);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
  const narrowerWidth = isMobile ? 320 : 1280;
  await page.setViewportSize({ width: narrowerWidth, height: isMobile ? 844 : 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(narrowerWidth);
});
