import { expect } from '@playwright/test';
import { ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

const plans = [
  { name: 'Netflix Premium', amountMinor: 260_000, currency: 'VND' },
  { name: 'ChatGPT Plus', amountMinor: 2_000, currency: 'USD' },
  { name: 'iCloud+ 2TB', amountMinor: 249_000, currency: 'VND' },
  { name: 'Spotify Premium', amountMinor: 89_000, currency: 'VND' },
  { name: 'YouTube Premium', amountMinor: 35_800, currency: 'VND' },
  { name: 'Cursor Pro', amountMinor: 2_000, currency: 'USD' },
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
  for (const plan of plans) {
    const response = await page.request.post('/api/plans', {
      headers: { Origin: worker.origin },
      data: { ...plan, intervalMonths: 1, renewalAnchor: today, paymentMethod: 'Thẻ Visa' },
    });
    expect(response.status()).toBe(201);
  }

  await page.reload();
  const list = page.getByRole('region', { name: 'Các gói' });
  const total = page.getByRole('region', { name: 'Tháng này mình trả' });
  const nav = page.getByRole('navigation', { name: 'Không gian làm việc' });
  await expect(list.getByRole('link', { name: 'Netflix Premium' })).toBeVisible();
  await expect(list.getByRole('link', { name: 'ChatGPT Plus' })).toBeVisible();
  await expect(total).toContainText('633.800đ');
  await expect(total).toContainText('40,00');
  await expect(page.getByRole('heading', { name: '30 ngày tới' })).toBeVisible();
  await page.screenshot({
    path: info.outputPath('wireframe-home-populated.png'),
    scale: 'css',
    animations: 'disabled',
  });

  // Responsive ordering from the comps. Keep these relative, not pixel snapshots.
  const bounds = (element: Element) => ({
    top: element.getBoundingClientRect().top,
    left: element.getBoundingClientRect().left,
  });
  const [listPosition, totalPosition, navPosition] = await Promise.all([
    list.evaluate(bounds),
    total.evaluate(bounds),
    nav.evaluate(bounds),
  ]);
  if (isMobile) {
    const greeting = page.getByRole('heading', { name: /^Chào / });
    // Mobile Home starts with the greeting, not a standalone bar for account actions.
    expect((await greeting.evaluate(bounds)).top).toBeLessThan(48);
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeHidden();
    expect(totalPosition.top).toBeLessThan(listPosition.top);
    expect(navPosition.top).toBeGreaterThan(844 / 2);
  } else {
    expect(navPosition.left).toBeLessThan(listPosition.left);
    expect(totalPosition.left).toBeGreaterThan(listPosition.left);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
});
