import { expect } from '@playwright/test';
import { invitedEmail, ownerEmail, requestSignInLink, test } from '../worker-fixture.ts';

test('adds a joined plan with a new recipient, sees it on Home, then edits and deletes it', async ({
  page,
  worker,
}) => {
  await page.goto(await requestSignInLink(page, worker, ownerEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await page.getByRole('button', { name: 'Thêm gói đầu tiên' }).click();
  const editor = page.getByRole('dialog', { name: 'Thêm gói' });
  await expect(editor).toBeVisible();
  await editor.getByLabel('Kiểu gói').selectOption('joined');
  await editor.getByLabel('Tên gói').fill('Phim gia đình');
  await editor.getByLabel('Số tiền').fill('50000');
  await editor.getByLabel('Tên người nhận').fill('Chị Hằng');
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page).toHaveURL(/\/plans\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: 'Phim gia đình' })).toBeVisible();
  await expect(page.getByText('Góp với Chị Hằng')).toBeVisible();
  // Expected dues only: there is never a "money sent" confirmation.
  await expect(page.getByRole('button', { name: 'Đã gửi' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Trang chủ' }).click();
  const total = page.getByRole('region', { name: 'Tháng này mình trả' });
  await expect(total).toContainText('50.000đ');
  const joined = page
    .getByRole('region', { name: 'Các gói' })
    .getByRole('link', { name: 'Phim gia đình' });
  await expect(joined).toContainText('Góp với Chị Hằng');
  await expect(page.getByRole('region', { name: '30 ngày tới' })).toContainText('Phim gia đình');

  await joined.click();
  await page.getByRole('button', { name: 'Sửa gói' }).click();
  const edit = page.getByRole('dialog', { name: 'Sửa gói mình tham gia' });
  await expect(edit.getByLabel('Tên gói')).toHaveValue('Phim gia đình');
  await expect(edit.locator('select[name="recipient"]')).toContainText('Chị Hằng');
  await edit.getByLabel('Tiền tệ').selectOption('USD');
  await edit.getByLabel('Số tiền').fill('10,50');
  await edit.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page.getByText('$10,5 USD', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  await expect(total).toContainText('$10,5');
  await expect(total).not.toContainText('50.000đ');

  await joined.click();
  await page.getByRole('button', { name: 'Tùy chọn gói' }).click();
  await page.getByRole('button', { name: 'Xóa gói' }).click();
  const deletion = page.getByRole('dialog', { name: 'Xóa gói mình tham gia?' });
  await deletion.getByRole('button', { name: 'Xóa gói' }).click();
  await expect(page).toHaveURL(/\/plans\/?$/);
  await expect(page.getByRole('button', { name: 'Thêm gói đầu tiên' })).toBeVisible();
});

test('at the Free contact cap, adding a new recipient is refused with a reason, existing ones still work', async ({
  page,
  worker,
}) => {
  // The bootstrap owner is comped Pro (no caps), so exercise the Free limit
  // through the invited owner's own workspace.
  await page.goto(await requestSignInLink(page, worker, invitedEmail));
  await page.getByRole('button', { name: 'Xác nhận đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Thêm gói đầu tiên' })).toBeVisible();
  await page.evaluate(async () => {
    for (let index = 0; index < 30; index++) {
      await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Người ${index}` }),
      });
    }
  });
  // Reload so the workspace picks up the contacts created straight through the API.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Thêm gói đầu tiên' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm gói đầu tiên' }).click();
  const editor = page.getByRole('dialog', { name: 'Thêm gói' });
  await editor.getByLabel('Kiểu gói').selectOption('joined');
  await editor.getByLabel('Tên gói').fill('Gói thử');
  await editor.getByLabel('Số tiền').fill('1000');
  const recipientSelect = editor.locator('select[name="recipient"]');
  await recipientSelect.selectOption('new');
  await editor.getByLabel('Tên người nhận').fill('Người thứ 31');
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(editor.getByRole('alert')).toContainText('30 người');
  await recipientSelect.selectOption({ label: 'Người 5' });
  await editor.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page).toHaveURL(/\/plans\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: 'Gói thử' })).toBeVisible();
  await expect(page.getByText('Góp với Người 5')).toBeVisible();
});
