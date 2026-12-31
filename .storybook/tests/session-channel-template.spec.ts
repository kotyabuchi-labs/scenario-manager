import { expect, test } from '@playwright/test';

import { pauseMockActions } from './pauseMockActions';

const openStory = (id: string) =>
  `/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`;

test(
  'チャンネル構成をキーボードだけで選べ、変更に失敗すると元に戻って読み上げられる',
  {
    tag: [
      '@case:storybook-session-channel-template',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(
      openStory(
        'pages-sessions-詳細-components-channeltemplatesection--save-failed',
      ),
    );
    const select = page.getByRole('combobox', {
      name: 'チャンネル構成',
      exact: true,
    });
    await expect(select).toHaveText('標準', { timeout: 30_000 });

    await page.keyboard.press('Tab');
    await expect(select).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option')).toHaveCount(5);
    await expect(
      page
        .getByRole('group', { name: '自分のテンプレート' })
        .getByRole('option'),
    ).toHaveText([/^いつもの CoC 卓/, /^密談多めの卓/]);
    // 一覧にフォーカスが移る前のキー操作は、一覧に届かない
    await expect(page.getByRole('listbox')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.getByRole('option').first()).toHaveAttribute(
      'data-highlighted',
    );
    await pauseMockActions(page);
    await page.keyboard.press('Enter');

    // 失敗の応答を待つ間は、選んだ構成と中身の要約を出している
    await expect(select).toHaveText('いつもの CoC 卓');
    await expect(
      page
        .getByRole('region', { name: 'Discordのチャンネル' })
        .getByText('3種類・PL別あり'),
    ).toBeVisible();
    await page.clock.resume();
    await expect(
      page
        .locator('[aria-live="polite"]')
        .getByText('チャンネル構成を変更できませんでした', { exact: true }),
    ).toBeVisible();
    await expect(select).toHaveText('標準');
    await expect(select).toBeFocused();
  },
);

for (const { caseId, id, field } of [
  {
    caseId: 'storybook-session-channel-template-retry',
    id: 'pages-sessions-詳細-components-channeltemplatesection--load-failed',
    field: 'チャンネル構成',
  },
  {
    caseId: 'storybook-session-new-channel-template-retry',
    id: 'pages-sessions-作成-components-channeltemplatefield--load-failed',
    field: 'Discordのチャンネル構成',
  },
]) {
  test(
    `チャンネル構成の取得に失敗すると「再試行」で取り直せる（${field}）`,
    {
      tag: [`@case:${caseId}`, '@variant:mobile', '@binding:main'],
    },
    async ({ page }) => {
      const viewport = { width: 390, height: 844 };
      await page.setViewportSize(viewport);
      await page.goto(openStory(id));
      const status = page.getByRole('status');
      const retry = page.getByRole('button', { name: '再試行', exact: true });
      const message = 'チャンネル構成を取得できませんでした';
      await expect(status).toHaveText(message, { timeout: 30_000 });
      await expect(retry).toHaveAccessibleDescription(message);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(viewport.width);

      await pauseMockActions(page);
      await retry.click();
      await expect(status).toHaveText('読み込んでいます');
      await page.clock.resume();
      await expect(status).toHaveText(message);

      await retry.click();
      await expect(
        page.getByRole('combobox', { name: field, exact: true }),
      ).toHaveText('標準');
      await expect(retry).toHaveCount(0);
    },
  );
}
