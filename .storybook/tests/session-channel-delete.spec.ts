import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';

const openStory = (name: string) =>
  `/iframe.html?id=${encodeURIComponent(
    `pages-sessions-詳細-components-channeltemplatesection--${name}`,
  )}&viewMode=story`;

test(
  'チャンネルの削除を確認からキーボードだけで行え、失敗も完了も読み上げられる',
  {
    tag: [
      '@case:storybook-session-channel-delete',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const section = page.getByRole('region', { name: 'Discordのチャンネル' });
    const opener = section.getByRole('button', { name: 'チャンネルを削除' });
    const dialog = page.getByRole('alertdialog', {
      name: /^\d+個のチャンネルを削除しますか？$/,
    });
    const input = dialog.getByRole('textbox', {
      name: '確認のため「削除する」と入力してください',
    });

    await page.goto(openStory('deletion-request-failed'));
    await expect(opener).toBeVisible({ timeout: 30_000 });
    // 先に「Discordで開く」に届く
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    // 入力するまでは、Enter でも実行されない
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('削除する');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('alert')).toHaveText(
      'チャンネルを削除できませんでした',
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(section.getByText('作成済み')).toBeVisible();

    // 開き直すと、前の失敗も入力も残っていない
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(
      dialog.getByRole('button', { name: 'キャンセル' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.goto(openStory('deletion-flow'));
    await expect(opener).toBeVisible({ timeout: 30_000 });
    // 先に「Discordで開く」に届く
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await page.keyboard.insertText('削除する');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(
      dialog.getByRole('button', { name: '削除する' }),
    ).toBeFocused();
    await pauseMockActions(page);
    await page.keyboard.press('Enter');
    await finishMockActions(page);
    await expect(dialog).toHaveCount(0);
    await expect(
      section.getByRole('heading', { name: 'Discordのチャンネル' }),
    ).toBeFocused();
    await expect(section.getByRole('status')).toHaveText(
      'チャンネルを削除しました。Discord で /channels を実行すると作り直せます。',
    );
    await expect(
      section.getByRole('combobox', { name: 'チャンネル構成' }),
    ).toBeVisible();
  },
);
