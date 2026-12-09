import { expect } from '@playwright/test';
import { ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

test('adds a personal plan, sees the Home total, then edits and deletes the plan', async ({
  page,
  worker,
  isMobile,
}) => {
  await page.goto(await requestSignInLink(page, worker, ownerEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await page.getByRole('button', { name: 'Thêm gói đầu tiên' }).click();
  const editor = page.getByRole('dialog', { name: 'Thêm gói cá nhân' });
  await expect(editor).toBeVisible();
  const { top, bottom } = await editor.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return { top: bounds.top, bottom: innerHeight - bounds.bottom };
  });
  if (isMobile) expect(bottom).toBeCloseTo(0, 0);
  else {
    expect(bottom).toBeGreaterThan(0);
    expect(top).toBeCloseTo(bottom, 0);
  }
  await editor.getByLabel('Tên gói').fill('Nhạc buổi sáng');
  await editor.getByLabel('Số tiền').fill('52000');
  await editor.getByLabel('Phương thức thanh toán').fill('Thẻ Visa');
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page).toHaveURL(/\/plans\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: 'Nhạc buổi sáng' })).toBeVisible();
  await expect(page.getByText('Thẻ Visa')).toBeVisible();

  await page.getByRole('link', { name: 'Trang chủ' }).click();
  await expect(page.getByRole('region', { name: 'Tháng này mình trả' })).toContainText('52.000đ');
  const homePlan = page
    .getByRole('region', { name: 'Các gói' })
    .getByRole('link', { name: 'Nhạc buổi sáng', exact: true });
  await homePlan.click();
  await page.getByRole('button', { name: 'Sửa gói' }).click();
  const edit = page.getByRole('dialog', { name: 'Sửa gói cá nhân' });
  await expect(edit.getByLabel('Tên gói')).toHaveValue('Nhạc buổi sáng');
  await edit.getByLabel('Tiền tệ').selectOption('USD');
  await edit.getByLabel('Số tiền').fill('19,99');
  await edit.getByLabel('Chu kỳ').selectOption('custom');
  await edit.getByLabel('Số tháng').fill('3');
  await edit.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page.getByText('Mỗi 3 tháng', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  const total = page.getByRole('region', { name: 'Tháng này mình trả' });
  await expect(total).toContainText('19,99');
  await expect(total).not.toContainText('52.000đ');

  await homePlan.click();
  await page.getByRole('button', { name: 'Tùy chọn gói' }).click();
  await page.getByRole('button', { name: 'Xóa gói' }).click();
  const deletion = page.getByRole('dialog', { name: 'Xóa gói cá nhân?' });
  await deletion.getByRole('button', { name: 'Hủy' }).click();
  await expect(page.getByRole('heading', { name: 'Nhạc buổi sáng' })).toBeVisible();
  await page.getByRole('button', { name: 'Tùy chọn gói' }).click();
  await page.getByRole('button', { name: 'Xóa gói' }).click();
  await deletion.getByRole('button', { name: 'Xóa gói' }).click();
  await expect(page).toHaveURL(/\/plans\/?$/);
  await expect(page.getByRole('button', { name: 'Thêm gói đầu tiên' })).toBeVisible();
});
