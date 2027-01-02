import { expect, test } from '@playwright/test';

import { MOCK_ACTION_DELAY_MS } from '../mocks/actionDelay';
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

test(
  'サーバーを選んでキーボードで作成すると、終わるまで選び直せず、終わると作成済みになる',
  {
    tag: [
      '@case:storybook-session-channel-create-submit',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const section = page.getByRole('region', { name: 'Discordのチャンネル' });
    const opener = section.getByRole('button', { name: 'チャンネルを作成' });
    const dialog = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const guilds = dialog.getByRole('radio');
    const create = dialog.getByRole('button', { name: '作成', exact: true });

    await page.goto(openStory('creation-flow'));
    await expect(opener).toBeVisible({ timeout: 30_000 });
    await opener.press('Enter');
    await expect(guilds).toHaveCount(3);
    // 作成先を選ぶまで作成できない
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await guilds.nth(0).press('Space');
    await expect(create).not.toHaveAttribute('aria-disabled', 'true');

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(create).toBeFocused();
    await pauseMockActions(page);
    await page.keyboard.press('Enter');
    // 先に、入れない人がいないかを確かめる
    await expect(
      dialog.getByRole('button', { name: '参加者を確認中' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(guilds.nth(1)).toBeDisabled();
    await page.clock.runFor(MOCK_ACTION_DELAY_MS);
    await expect(
      dialog.getByRole('button', { name: '作成中' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(guilds.nth(0)).toBeChecked();
    await expect(guilds.nth(1)).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'ほかのサーバー' }),
    ).toBeDisabled();
    // ダイアログの背景は読み上げの対象から外れる。外れている間に文を入れると読まれない
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const notice = Array.from(document.querySelectorAll('output')).find(
          ({ textContent }) => textContent === 'チャンネルを作成しました',
        );
        if (!notice) return;
        observer.disconnect();
        document.body.dataset.announced =
          notice.closest('[aria-hidden="true"]') === null ? 'heard' : 'hidden';
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await finishMockActions(page);

    await expect(dialog).toHaveCount(0);
    await expect(section.getByText('作成済み')).toBeVisible();
    await expect(section.getByRole('status')).toHaveText(
      'チャンネルを作成しました',
    );
    await expect(page.locator('body')).toHaveAttribute(
      'data-announced',
      'heard',
    );
    await expect(opener).toHaveCount(0);
    // 開いたボタンは無くなるので、見出しに移る
    await expect(
      section.getByRole('heading', { name: 'Discordのチャンネル' }),
    ).toBeFocused();
  },
);

test(
  '入れない人がいると作る前に名前を出し、キーボードで戻ることも、そのまま作成することもできる',
  {
    tag: [
      '@case:storybook-session-channel-missing',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    const section = page.getByRole('region', { name: 'Discordのチャンネル' });
    const choosing = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const asking = page.getByRole('dialog', {
      name: 'まだ入れない人が3人います',
    });
    const guild = choosing.getByRole('radio').first();
    const create = choosing.getByRole('button', { name: '作成', exact: true });

    await page.goto(openStory('creation-flow-with-missing'));
    const opener = section.getByRole('button', { name: 'チャンネルを作成' });
    await expect(opener).toBeVisible({ timeout: 30_000 });
    await opener.press('Enter');
    await guild.press('Space');
    await expect(create).not.toHaveAttribute('aria-disabled', 'true');
    await create.press('Enter');

    await expect(
      asking
        .getByRole('list', { name: '週末TRPG部に未参加' })
        .getByRole('listitem'),
    ).toContainText(['ミナト', 'しおり']);
    await expect(
      asking.getByRole('list', { name: 'Discord未連携' }).getByRole('listitem'),
    ).toContainText(['灯台守']);
    const back = asking.getByRole('button', { name: '戻る' });
    await page.keyboard.press('Tab');
    await expect(back).toBeFocused();
    await page.keyboard.press('Enter');
    // 作らずに、選んだサーバーのまま戻る
    await expect(guild).toBeChecked();
    await expect(guild).toBeFocused();
    await expect(section.getByText('作成済み')).toHaveCount(0);

    await create.press('Enter');
    await expect(asking).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(
      asking.getByRole('button', { name: 'このまま作成' }),
    ).toBeFocused();
    await pauseMockActions(page);
    await page.keyboard.press('Enter');
    await expect(
      choosing.getByRole('button', { name: '作成中' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await finishMockActions(page);
    await expect(choosing).toHaveCount(0);
    await expect(section.getByText('作成済み')).toBeVisible();
  },
);

test(
  '作成中に閉じると「作成中」の札に変わり、Botの権限で失敗すると、節の中の追加のリンクにキーボードで届く',
  {
    tag: [
      '@case:storybook-session-channel-rejected',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const section = page.getByRole('region', { name: 'Discordのチャンネル' });
    const opener = section.getByRole('button', { name: 'チャンネルを作成' });
    const dialog = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const create = dialog.getByRole('button', { name: '作成', exact: true });
    const alert = section.getByRole('alert');

    await page.goto(openStory('creation-rejected'));
    await expect(opener).toBeVisible({ timeout: 30_000 });
    await opener.press('Enter');
    await dialog.getByRole('radio').first().press('Space');
    await expect(create).not.toHaveAttribute('aria-disabled', 'true');
    await pauseMockActions(page);
    await create.press('Enter');
    await page.clock.runFor(MOCK_ACTION_DELAY_MS);
    await expect(dialog.getByRole('button', { name: '作成中' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.clock.runFor(MOCK_ACTION_DELAY_MS / 2);
    await expect(dialog).toHaveCount(0);
    await expect(section.getByText('作成中')).toBeVisible();
    await expect(opener).toHaveCount(0);
    await expect(
      section.getByRole('heading', { name: 'Discordのチャンネル' }),
    ).toBeFocused();
    await finishMockActions(page);

    await expect(alert).toContainText(
      'Botの権限が足りず、チャンネルを作成できませんでした',
    );
    await expect(alert.getByRole('listitem')).toHaveText([
      'ロールの管理',
      '接続',
    ]);
    await opener.focus();
    await page.keyboard.press('Tab');
    const invite = alert.getByRole('link', {
      name: /^Botの権限を追加\s*（新しいタブで開く）$/,
    });
    await expect(invite).toBeFocused();
    await expect(invite).toHaveAttribute(
      'href',
      /^https:\/\/discord\.com\/oauth2\/authorize\?.*guild_id=900000000000000001/,
    );
    await expect(invite).toHaveAttribute('target', '_blank');

    // もう一度開くと、前の失敗は消える
    await opener.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(
      page.getByText('Botの権限が足りず、チャンネルを作成できませんでした'),
    ).toHaveCount(0);
  },
);

test(
  'Botの権限が足りないと作成できず、追加のリンクにキーボードで届き、戻ると確かめ直す',
  {
    tag: [
      '@case:storybook-session-channel-permissions',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = page.getByRole('dialog', { name: 'チャンネルの作成先' });
    const missing = dialog
      .getByRole('list', { name: 'Botに足りない権限' })
      .getByRole('listitem');
    const create = dialog.getByRole('button', { name: '作成', exact: true });

    await page.goto(openStory('missing-permissions', 'createchannelsdialog'));
    await expect(dialog.getByText('Botの権限が足りません')).toBeVisible({
      timeout: 30_000,
    });
    await expect(missing).toHaveText(['ロールの管理', '接続']);
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await dialog.getByRole('button', { name: 'ほかのサーバー' }).focus();
    await page.keyboard.press('Tab');
    const invite = dialog.getByRole('link', {
      name: /^Botの権限を追加\s*（新しいタブで開く）$/,
    });
    await expect(invite).toBeFocused();
    await expect(invite).toHaveAttribute(
      'href',
      /^https:\/\/discord\.com\/oauth2\/authorize\?.*guild_id=900000000000000002/,
    );
    await expect(invite).toHaveAttribute('target', '_blank');

    // Discord のタブから戻る
    await page.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange')),
    );
    await expect(dialog.getByText('Botの権限がまだ足りません')).toBeVisible();
    await expect(missing).toHaveText(['接続']);
    await expect(invite).toBeFocused();
  },
);
