import { expect, test } from '@playwright/test';

import { closeLoginPrompt } from './closeLoginPrompt';

import type { Locator, Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const detail = page.getByRole('region', {
    name: 'セッション詳細',
    exact: true,
  });
  await expect(detail).toBeVisible({ timeout: 30_000 });
  return detail;
};

/** Ark の Switch は見えない input を持つので、ラベルごと押す。 */
const switchRoot = (scope: Locator, label: string) =>
  scope
    .locator('[data-scope="switch"][data-part="root"]')
    .filter({ hasText: label });

/** 主催者だけに出す、進行状況の欄 */
const progressRegion = (detail: Locator) =>
  detail.getByRole('region', { name: '進行状況', exact: true });

/** Escで閉じ、開き直して閉じるボタンで閉じる。 */
const dismissTwice = async (
  page: Page,
  open: () => Promise<void>,
  dialog: Locator,
  closeName: string,
) => {
  await open();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await open();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: closeName, exact: true }).click();
  await expect(dialog).toBeHidden();
};

test(
  '主催者はリンクの追加と削除、基本情報の編集、募集の締め切り、セッションの取り消しを確定できる',
  {
    tag: [
      '@case:storybook-session-detail-manager-dialogs',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--default');
    await expect(progressRegion(detail)).toBeVisible();
    const tools = page.getByRole('region', {
      name: '会場・ツール',
      exact: true,
    });

    await test.step('横の案内には、募集の締め切りとセッションの取り消しを出さない', async () => {
      const aside = page.getByRole('complementary', {
        name: 'セッションの案内',
        exact: true,
      });
      await expect(
        aside.getByRole('heading', { name: '目次', exact: true }),
      ).toBeVisible();
      await expect(
        aside.getByRole('button', { name: '募集を締め切る' }),
      ).toHaveCount(0);
      await expect(
        aside.getByRole('button', { name: 'セッションの操作' }),
      ).toHaveCount(0);
    });

    await test.step('リンクを追加して閉じる', async () => {
      await tools
        .getByRole('button', { name: 'リンクを追加', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'リンクを追加',
        exact: true,
      });
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('textbox', { name: /URL/ })
        .fill('https://discord.gg/storybook');
      await dialog.getByRole('button', { name: '追加', exact: true }).click();
      await expect(dialog).toBeHidden();
    });

    await test.step('既存リンクの削除を確定する', async () => {
      const remove = tools.getByRole('button', { name: /を削除$/ }).first();
      const removeName = (await remove.getAttribute('aria-label')) ?? '';
      await remove.click();
      const dialog = page.getByRole('alertdialog', {
        name: `「${removeName.replace(/を削除$/, '')}」を削除しますか？`,
      });
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('button', { name: '削除する', exact: true })
        .click();
      await expect(dialog).toBeHidden();
    });

    await test.step('基本情報の切り替え・シナリオの選択と解除を保存する', async () => {
      await detail
        .getByRole('button', { name: '基本情報を編集', exact: true })
        .click();
      const beginner = detail.getByRole('checkbox', { name: '初心者歓迎' });
      const beginnerBefore = await beginner.isChecked();
      await switchRoot(detail, '初心者歓迎').click();
      await expect(beginner).toBeChecked({ checked: !beginnerBefore });
      const visibility = (name: string) =>
        detail.getByRole('radio', { name, exact: true });
      await expect(visibility('全体公開')).toBeChecked();
      await detail.getByText('フォロワーのみ', { exact: true }).click();
      await expect(visibility('フォロワーのみ')).toBeChecked();
      await page.keyboard.press('ArrowDown');
      await expect(visibility('URLを知っている人だけ')).toBeChecked();
      for (const description of [
        '募集一覧に表示されます',
        'GMのフォロワーにだけ表示されます',
        '募集一覧には表示されません',
      ]) {
        await expect(
          detail.getByText(description, { exact: true }),
        ).toBeVisible();
      }

      await detail
        .getByRole('button', { name: 'シナリオを変更', exact: true })
        .click();
      const search = page.getByRole('dialog', {
        name: 'シナリオを選ぶ',
        exact: true,
      });
      await expect(search).toBeVisible();
      const candidate = search.getByRole('radio').first();
      await expect(candidate).toBeVisible({ timeout: 15_000 });
      await candidate.click();
      await search.getByRole('button', { name: '選択', exact: true }).click();
      await expect(search).toBeHidden();

      const unset = detail.getByRole('button', {
        name: 'シナリオを解除',
        exact: true,
      });
      await unset.click();
      await expect(unset).toBeHidden();

      const save = detail.getByRole('button', { name: '保存', exact: true });
      await save.click();
      await expect(save).toBeHidden({ timeout: 15_000 });
    });

    await test.step('募集の締め切りをEsc・キャンセルで閉じ、締め切りを確定する', async () => {
      const open = () =>
        detail
          .getByRole('button', { name: '募集を締め切る', exact: true })
          .click();
      const dialog = page.getByRole('alertdialog', {
        name: '募集を締め切りますか？',
      });
      await dismissTwice(page, open, dialog, 'キャンセル');
      await open();
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('button', { name: '締め切る', exact: true })
        .click();
      await expect(dialog).toBeHidden({ timeout: 15_000 });
    });

    await test.step('セッションの取り消しをEsc・戻るで閉じ、確認の文字を入れて確定する', async () => {
      const menu = detail.getByRole('button', {
        name: 'セッションの操作',
        exact: true,
      });
      const dialog = page.getByRole('alertdialog', {
        name: 'セッションを取り消しますか？',
      });
      const open = async () => {
        await menu.click();
        await page
          .getByRole('menuitem', { name: 'セッションを取り消す' })
          .click();
      };
      await dismissTwice(page, open, dialog, '戻る');
      const reason = dialog.getByRole('textbox', { name: /取り消し理由/ });
      const confirmText = dialog.getByRole('textbox', {
        name: /と入力してください/,
      });
      // 入力してから閉じると、閉じきったときに入力が消える
      await open();
      await expect(dialog).toBeVisible();
      await reason.fill('急用のため');
      await confirmText.fill('取り');
      await expect(reason).toHaveValue('急用のため');
      await expect(confirmText).toHaveValue('取り');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await open();
      await expect(dialog).toBeVisible();
      await expect(reason).toHaveValue('');
      await expect(confirmText).toHaveValue('');
      await reason.fill('急用のため');
      await confirmText.fill('取り消す');
      await dialog
        .getByRole('button', { name: 'セッションを取り消す', exact: true })
        .click();
      await expect(dialog).toBeHidden({ timeout: 15_000 });
    });

    await test.step('リンクの追加でログインが切れ、案内を閉じると「追加」に戻る', async () => {
      const expired = await openStory(
        page,
        'pages-sessions-詳細--save-link-login-expired',
      );
      await expired
        .getByRole('button', { name: 'リンクを追加', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'リンクを追加',
        exact: true,
      });
      const url = dialog.getByRole('textbox', { name: /URL/ });
      await url.fill('https://discord.gg/storybook');
      // 入力欄から送信しても、戻り先は送信のボタンになる
      await url.press('Enter');
      const submit = dialog.getByRole('button', { name: '追加', exact: true });
      await closeLoginPrompt(page);
      await expect(submit).toBeFocused();
    });
  },
);

test(
  '参加者は辞退の確認をEsc・キャンセルで閉じ、辞退を送信できる',
  {
    tag: [
      '@case:storybook-session-detail-withdraw',
      '@variant:participant-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--as-participant');
    await expect(progressRegion(detail)).toHaveCount(0);
    const open = () =>
      detail.getByRole('button', { name: '辞退する', exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: 'セッションから辞退しますか？',
    });
    await dismissTwice(page, open, dialog, '戻る');
    const reason = dialog.getByRole('textbox', { name: /辞退の理由/ });
    // 入力してから閉じると、閉じきったときに入力が消える
    await open();
    await expect(dialog).toBeVisible();
    await reason.fill('予定が合わなくなりました');
    await expect(reason).toHaveValue('予定が合わなくなりました');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await open();
    await expect(dialog).toBeVisible();
    await expect(reason).toHaveValue('');
    await reason.fill('予定が合わなくなりました');
    await dialog.getByRole('button', { name: '辞退する', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  },
);

test(
  'ログイン済みで未参加の人は参加申請のダイアログをEsc・キャンセルで閉じ、申請を送れる',
  {
    tag: [
      '@case:storybook-session-detail-participation-request',
      '@variant:visitor-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--as-visitor');
    await expect(progressRegion(detail)).toHaveCount(0);
    const open = () =>
      detail.getByRole('button', { name: '参加申請', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'セッションに参加申請' });
    await dismissTwice(page, open, dialog, 'キャンセル');
    const radios = dialog.getByRole('radio');
    const message = dialog.getByRole('textbox', { name: /一言メッセージ/ });
    // 選び直して入力してから閉じると、閉じきったときに初期の選択と空の入力に戻る
    await open();
    await expect(dialog).toBeVisible();
    await expect(radios.first()).toBeChecked();
    await radios.nth(1).check();
    await message.fill('よろしくお願いします');
    await expect(radios.nth(1)).toBeChecked();
    await expect(message).toHaveValue('よろしくお願いします');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await open();
    await expect(dialog).toBeVisible();
    await expect(radios.first()).toBeChecked();
    await expect(radios.nth(1)).not.toBeChecked();
    await expect(message).toHaveValue('');
    await radios.nth(1).check();
    await message.fill('よろしくお願いします');
    await dialog
      .getByRole('button', { name: '申請を送る', exact: true })
      .click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  },
);

test(
  '承認待ちの人は申請取り消しの確認をEsc・戻るで閉じ、取り消しを確定できる',
  {
    tag: [
      '@case:storybook-session-detail-cancel-application',
      '@variant:pending-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--as-pending');
    await expect(progressRegion(detail)).toHaveCount(0);
    const open = () =>
      detail.getByRole('button', { name: '申請取り消し', exact: true }).click();
    const dialog = page.getByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
    });
    await dismissTwice(page, open, dialog, '戻る');
    await open();
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole('button', { name: '申請を取り消す', exact: true })
      .click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  },
);
