import { expect } from '@playwright/test';
import { ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

test('creates a hosted plan, reuses a contact, and shows that contact’s share', async ({
  page,
  worker,
}) => {
  await page.goto(await requestSignInLink(page, worker, ownerEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await page.getByRole('button', { name: 'Thêm gói đầu tiên' }).click();
  const editor = page.getByRole('dialog', { name: 'Thêm gói' });
  await editor.getByLabel('Kiểu gói').selectOption('joined');
  await editor.getByLabel('Tên gói').fill('Gói mình tham gia');
  await editor.getByLabel('Số tiền').fill('10000');
  await editor.getByLabel('Tên người nhận').fill('Chị Lan');
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page.getByText('Góp với Chị Lan')).toBeVisible();
  await page.getByRole('link', { name: 'Các gói', exact: true }).last().click();
  await page.getByRole('button', { name: 'Thêm gói', exact: true }).click();
  await editor.getByLabel('Kiểu gói').selectOption('hosted');
  await editor.getByLabel('Tên gói').fill('Gói xem phim');
  await editor.getByLabel('Số tiền').fill('120000');
  await editor.getByLabel('Phương thức thanh toán').fill('Thẻ Visa');
  const renewal = editor.getByLabel('Ngày gia hạn');
  const prior = new Date(`${await renewal.inputValue()}T00:00:00Z`);
  prior.setUTCDate(prior.getUTCDate() - 2);
  const earlier = prior.toISOString().slice(0, 10);
  await renewal.fill(earlier);
  await expect(editor.getByLabel('Ngày bắt đầu góp')).toHaveValue(earlier);
  await editor.getByLabel('Chu kỳ góp').selectOption('monthly');
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page.getByRole('heading', { name: 'Gói xem phim' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm người' }).click();
  const member = page.getByRole('dialog', { name: 'Thêm người góp' });
  await member.getByLabel('Liên hệ').selectOption({ label: 'Chị Lan' });
  await member.getByLabel('Ngày tham gia').fill(earlier);
  await member.getByLabel('Cách góp').selectOption('fixed');
  await member.getByLabel('Số tiền mỗi kỳ góp').fill('130000');
  await member.getByRole('button', { name: 'Thêm người góp' }).click();
  await expect(member.getByRole('alert')).toContainText('10.000đ');
  await member.getByLabel('Số tiền mỗi kỳ góp').fill('50000');
  await member.getByRole('button', { name: 'Thêm người góp' }).click();
  const contributors = page.getByRole('region', { name: 'Người góp' });
  await expect(contributors).toContainText('Chị Lan');
  await expect(contributors).toContainText('50.000đ');
  await expect(contributors).toContainText('70.000đ');
  await page.reload();
  await expect(contributors).toContainText('Chị Lan');

  // The first period started two days ago, so Chị Lan is overdue.
  await expect(contributors).toContainText('Quá 2 ngày');
  await contributors.getByRole('button', { name: 'Ghi nhận Chị Lan' }).click();
  const receipt = page.getByRole('dialog', { name: 'Ghi nhận tiền góp' });
  await expect(receipt.getByRole('radio', { name: '1', exact: true })).toBeChecked();
  await expect(receipt.getByRole('list', { name: 'Các kỳ sẽ ghi' })).toContainText('50.000đ');
  await expect(receipt.getByLabel('Số tiền nhận')).toHaveValue('50000');
  await receipt.getByText('Tiền mặt', { exact: true }).click();
  await expect(receipt.getByRole('radio', { name: 'Tiền mặt' })).toBeChecked();
  await expect(receipt).toContainText('Sau lần này: trả đến');
  await receipt.getByRole('button', { name: 'Đã nhận' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Đã ghi 50.000đ của Chị Lan' }),
  ).toBeVisible();
  await expect(contributors).toContainText('Đã trả đến');
  await expect(contributors.getByRole('region', { name: 'Lịch sử góp' })).toContainText('Tiền mặt');
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã hoàn tác' })).toBeVisible();
  await expect(contributors).toContainText('Quá 2 ngày');
  await expect(contributors.getByRole('region', { name: 'Lịch sử góp' })).toContainText('Đã hủy');

  // Home lists the overdue contributor and opens Ghi nhận from there.
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  const overdue = page.getByRole('region', { name: /^Quá hạn/ });
  await expect(overdue).toContainText('Chị Lan');
  await expect(page.getByRole('region', { name: 'Còn phải thu' })).toContainText('50.000đ');
  await overdue.getByRole('link', { name: /Ghi nhận Chị Lan/ }).click();
  await expect(page.getByRole('dialog', { name: 'Ghi nhận tiền góp' })).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Ghi nhận tiền góp' })
    .getByRole('button', { name: 'Hủy' })
    .click();

  await page.getByRole('button', { name: 'Tạm dừng thu góp' }).click();
  await page
    .getByRole('dialog', { name: 'Tạm dừng?' })
    .getByRole('button', { name: 'Tạm dừng' })
    .click();
  await expect(contributors.getByRole('button', { name: 'Thêm người' })).toHaveCount(0);
  await expect(contributors).toContainText('Chị Lan');
  await expect(contributors).toContainText('Tạm dừng từ');
  await expect(contributors).toContainText('50.000đ');
});
