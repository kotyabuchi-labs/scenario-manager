import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';

const openStory = (name: string, component = 'channeltemplatesection') =>
  `/iframe.html?id=${encodeURIComponent(
    `pages-sessions-詳細-components-${component}--${name}`,
  )}&viewMode=story`;

test(
  '作ったチャンネルへのリンクにキーボードで届き、Discord を新しいタブで開く',
  {
    tag: [
      '@case:storybook-session-channel-open',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const link = page
      .getByRole('region', { name: 'Discordのチャンネル' })
      .getByRole('link', { name: /^Discordで開く\s*（新しいタブで開く）$/ });

    await page.goto(openStory('created'));
    await expect(link).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute(
      'href',
      'https://discord.com/channels/900000000000000001/900000000000000002',
    );
    await expect(link).toHaveAttribute('target', '_blank');
  },
);

test(
  '作成先のサーバーをキーボードだけで選べ、閉じると開いたボタンに戻る',
  {
    tag: [
      '@case:storybook-session-channel-guilds',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const opener = page
      .getByRole('region', { name: 'Discordのチャンネル' })
      .getByRole('button', { name: 'チャンネルを作成' });
    const dialog = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const guilds = dialog.getByRole('radio');
    const other = dialog.getByRole('button', { name: 'ほかのサーバー' });

    await page.goto(openStory('default'));
    await expect(opener).toBeVisible({ timeout: 30_000 });
    // 先に構成を選ぶ欄に届く
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(guilds).toHaveCount(3);
    await expect(dialog.getByRole('button', { name: '閉じる' })).toBeFocused();
    await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);

    await page.keyboard.press('Tab');
    await expect(guilds.nth(0)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(guilds.nth(0)).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(guilds.nth(1)).toBeChecked();
    // 「チャンネルの管理」の権限が無いサーバーは飛ばす
    await expect(guilds.nth(2)).toBeDisabled();
    await page.keyboard.press('ArrowDown');
    await expect(guilds.nth(0)).toBeChecked();

    await page.keyboard.press('Tab');
    await expect(other).toBeFocused();
    await expect(other).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(other).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    const invite = dialog.getByRole('link', {
      name: /^Botをサーバーに追加\s*（新しいタブで開く）$/,
    });
    await expect(invite).toBeFocused();
    await expect(invite).toHaveAttribute(
      'href',
      /^https:\/\/discord\.com\/oauth2\/authorize\?/,
    );
    await expect(invite).toHaveAttribute('target', '_blank');
    await page.keyboard.press('Tab');
    const reload = dialog.getByRole('button', { name: '再読み込み' });
    await expect(reload).toBeFocused();
    await pauseMockActions(page);
    await page.keyboard.press('Enter');
    // 取得の始まりは、時計が少し進んでから画面に伝わる
    await page.clock.runFor(50);
    await expect(reload).toHaveAttribute('aria-disabled', 'true');
    await finishMockActions(page);
    // 取得し直しても、選んだサーバーは残る
    await expect(reload).not.toHaveAttribute('aria-disabled', 'true');
    await expect(guilds.nth(0)).toBeChecked();

    await page.keyboard.press('Tab');
    await expect(
      dialog.getByRole('button', { name: 'キャンセル' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // 開き直すと、選び直しから始まる
    await page.keyboard.press('Enter');
    await expect(guilds).toHaveCount(3);
    await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  },
);

test(
  '作成先が無いときと取得できないときに、次の操作へキーボードで進める',
  {
    tag: [
      '@case:storybook-session-channel-guilds-empty',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const guilds = dialog.getByRole('radio');

    await page.goto(openStory('no-guilds', 'createchannelsdialog'));
    await expect(
      dialog.getByText('作成できるサーバーがありません'),
    ).toBeVisible({ timeout: 30_000 });
    const invite = dialog.getByRole('link', {
      name: /^Botをサーバーに追加\s*（新しいタブで開く）$/,
    });
    await page.keyboard.press('Tab');
    await expect(invite).toBeFocused();
    await expect(invite).toHaveAttribute(
      'href',
      /^https:\/\/discord\.com\/oauth2\/authorize\?/,
    );
    await page.keyboard.press('Tab');
    await expect(
      dialog.getByRole('button', { name: '再読み込み' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(guilds).toHaveCount(3);
    // 押したボタンが無くなっても、フォーカスは並んだサーバーに移る
    await expect(guilds.nth(0)).toBeFocused();

    await page.goto(openStory('load-failed', 'createchannelsdialog'));
    await expect(dialog.getByRole('alert')).toHaveText(
      'サーバーを取得できませんでした',
      { timeout: 30_000 },
    );
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: '再試行' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(guilds).toHaveCount(3);
    await expect(guilds.nth(0)).toBeFocused();
    await expect(dialog.getByRole('alert')).toHaveCount(0);

    await page.goto(openStory('unlinked', 'createchannelsdialog'));
    await expect(dialog.getByText('Discordを連携していません')).toBeVisible({
      timeout: 30_000,
    });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const settings = dialog.getByRole('link', { name: 'アプリ設定で連携' });
    await expect(settings).toBeFocused();
    await expect(settings).toHaveAttribute('href', '/settings#discord');
  },
);
