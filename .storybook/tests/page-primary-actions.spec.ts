import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (
  page: Page,
  id: string,
  size: { width: number; height: number } = { width: 1920, height: 1080 },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

const mobile = { width: 390, height: 844 };

/** 未ログインの案内から、ログイン / 新規登録のダイアログを開いて閉じる。 */
const promptLogin = async (page: Page, story: string) => {
  await openStory(page, story);
  const dialog = page.getByRole('dialog', {
    name: 'ログイン / 新規登録',
    exact: true,
  });
  await page
    .getByRole('button', { name: 'ログイン / 新規登録', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'あとで', exact: true }).click();
  await expect(dialog).toBeHidden();
};

/**
 * 送信中（押せない状態）のボタンが出るまで待つ。送信中の表示は 0.8 秒で消え、押したあとに見に行くと
 * 消えてから見ることがあるので、押す前に呼んで描画のたびに見張る。
 * 送信中は名前に読み込み中の表示が加わるため、部分一致で探す。
 */
const waitForPendingButton = (page: Page, name: string) =>
  page.waitForFunction(
    (text) =>
      [...document.querySelectorAll('button[aria-disabled="true"]')].some(
        (button) => button.textContent?.includes(text),
      ),
    name,
  );

test(
  '未ログインのセッション一覧・履歴・ホームからログインを案内する',
  {
    tag: [
      '@case:storybook-guest-login-prompts',
      '@variant:guest-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('セッション一覧', async () => {
      await promptLogin(page, 'pages-sessions-一覧--guest');
    });
    await test.step('セッション履歴', async () => {
      await promptLogin(page, 'pages-sessions-履歴--guest');
    });
    await test.step('ホーム', async () => {
      await promptLogin(page, 'pages-home-ホーム--guest');
    });
  },
);

test(
  'プロフィールを編集して取り消し、更新し、ログアウトする',
  {
    tag: [
      '@case:storybook-profile-form-actions',
      '@variant:profile-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-profile-設定--default');
    const form = page.getByRole('form', { name: 'プロフィールを編集' });
    const nickname = form.getByRole('textbox', { name: /表示名/ });
    const original = await nickname.inputValue();

    await test.step('入力すると未保存になり、取り消すと元に戻る', async () => {
      await nickname.fill('あかねTRPG');
      await expect(page.getByText('未保存の変更があります')).toBeVisible();
      await page
        .getByRole('button', { name: '変更を取り消す', exact: true })
        .click();
      await expect(nickname).toHaveValue(original);
    });

    await test.step('入力して更新すると、未保存の表示が消える', async () => {
      await nickname.fill('あかねTRPG');
      await expect(page.getByText('未保存の変更があります')).toBeVisible();
      await page.getByRole('button', { name: '更新する', exact: true }).click();
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: 'プロフィールを更新しました' }),
      ).toBeVisible();
      await expect(page.getByText('未保存の変更があります')).toBeHidden();
      await expect(nickname).toHaveValue('あかねTRPG');
    });

    await test.step('ログアウトを押すと処理中の表示になる', async () => {
      const logout = page
        .getByRole('region', { name: 'アカウント' })
        .getByRole('button', { name: /ログアウト/ });
      const pending = waitForPendingButton(page, 'ログアウト');
      await logout.click();
      await pending;
    });
  },
);

test(
  'プロフィールの入力が左の見え方と文字数に映る',
  {
    tag: [
      '@case:storybook-profile-form-fields',
      '@variant:profile-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-profile-設定--default');
    const form = page.getByRole('form', { name: 'プロフィールを編集' });
    const preview = page.getByRole('region', { name: 'プロフィール設定' });

    await test.step('表示名', async () => {
      await form.getByRole('textbox', { name: /表示名/ }).fill('あかねTRPG');
      await expect(
        preview.getByText('あかねTRPG', { exact: true }),
      ).toBeVisible();
    });

    await test.step('ユーザーIDは先頭の「@」を押しても入力欄に移る', async () => {
      const userName = form.getByRole('textbox', { name: /ユーザーID/ });
      await form.getByText('@', { exact: true }).click();
      await expect(userName).toBeFocused();
      await userName.fill('akane_new');
      await expect(
        preview.getByText('@akane_new', { exact: true }),
      ).toBeVisible();
    });

    await test.step('自己紹介', async () => {
      await form
        .getByRole('textbox', { name: '自己紹介', exact: true })
        .fill('週末に遊んでいます');
      await expect(
        preview.getByText('週末に遊んでいます', { exact: true }),
      ).toBeVisible();
      await expect(form.getByText('9 / 500', { exact: true })).toBeVisible();
    });
  },
);

test(
  'シナリオの取り込みで、対応外のURLを読み込むとエラーを出す',
  {
    tag: [
      '@case:storybook-scenario-import-url-submit',
      '@variant:import-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-インポート--default');
    const url = page.getByRole('textbox', { name: /シナリオURL/ });
    await url.fill('https://example.com/not-supported');
    await page.getByRole('button', { name: '読み込む', exact: true }).click();
    await expect(url).toHaveAttribute('aria-invalid', 'true');
  },
);

test(
  '参加申請管理と日程の確定から、セッション詳細へ戻れる',
  {
    tag: [
      '@case:storybook-session-workspace-back-links',
      '@variant:workspace-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    for (const story of [
      'pages-sessions-参加申請管理--default',
      'pages-sessions-日程の確定--default',
      'pages-sessions-スケジュールの提出--default',
    ]) {
      await test.step(story, async () => {
        await openStory(page, story);
        const back = page
          .getByRole('link', { name: 'セッション詳細に戻る', exact: true })
          .filter({ visible: true })
          .first();
        await expect(back).toHaveAttribute('href', /^\/sessions\/[^/]+$/);
      });
    }
  },
);

test(
  'スケジュールの提出で時間帯を追加して保存する',
  {
    tag: [
      '@case:storybook-availability-submit',
      '@variant:availability-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-スケジュールの提出--unsubmitted');
    const start = page.getByRole('textbox', { name: '開始', exact: true });
    const end = page.getByRole('textbox', { name: '終了', exact: true });

    await test.step('開始と終了を入れて追加すると、未保存になる', async () => {
      await page
        .getByRole('button', { name: '開始を30分遅らせる', exact: true })
        .click();
      await expect(start).not.toHaveValue('');
      await page
        .getByRole('button', { name: '終了を30分遅らせる', exact: true })
        .click();
      await expect(end).not.toHaveValue('');
      await page
        .getByRole('button', { name: 'スケジュールを追加', exact: true })
        .click();
      await expect(page.getByText('未保存の変更があります')).toBeVisible();
    });

    await test.step('提出を保存すると、未保存の表示が消える', async () => {
      await page
        .getByRole('button', { name: '提出を保存', exact: true })
        .click();
      await expect(page.getByText('未保存の変更があります')).toBeHidden();
    });
  },
);

test(
  'スマホのスケジュールの提出で、他の人のスケジュールを開いて閉じる',
  {
    tag: [
      '@case:storybook-availability-mobile-sidebar',
      '@variant:availability-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-スケジュールの提出--mobile', mobile);
    const toggle = page.getByRole('button', {
      name: '他の人のスケジュール',
      exact: true,
    });
    const drawer = page.getByRole('dialog', {
      name: '他の人のスケジュール',
      exact: true,
    });
    await toggle.click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await toggle.click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: '閉じる', exact: true }).click();
    await expect(drawer).toBeHidden();
  },
);

test(
  '作者がフィードバックを編集して更新し、削除を確定する',
  {
    tag: [
      '@case:storybook-feedback-author-confirm',
      '@variant:author-confirm-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-詳細--as-author');
    const detail = page.getByRole('region', {
      name: 'フィードバック詳細',
      exact: true,
    });

    await test.step('編集して更新すると、ダイアログが閉じる', async () => {
      await detail
        .getByRole('button', { name: 'このフィードバックを編集', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'フィードバックを編集',
        exact: true,
      });
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('textbox', { name: 'タイトル必須', exact: true })
        .fill('更新したタイトル');
      await dialog
        .getByRole('button', { name: '更新する', exact: true })
        .click();
      await expect(dialog).toBeHidden();
    });

    await test.step('削除を確定すると、送信中になる', async () => {
      await detail
        .getByRole('button', { name: 'このフィードバックを削除', exact: true })
        .click();
      const dialog = page.getByRole('alertdialog', {
        name: 'フィードバックを削除しますか？',
        exact: true,
      });
      await dialog
        .getByRole('textbox', {
          name: '確認のため「削除する」と入力してください',
          exact: true,
        })
        .fill('削除する');
      const confirm = dialog.getByRole('button', { name: /削除する/ });
      // 確認の語を入れる前も押せない状態なので、押せるようになってから見張る
      await expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
      const pending = waitForPendingButton(page, '削除する');
      await confirm.click();
      await pending;
    });
  },
);
