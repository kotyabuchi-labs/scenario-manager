import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const VIDEO_SECTION = 'pages-scenarios-詳細-components-videosection';

const openStory = async (
  page: Page,
  id: string,
  viewport = { width: 1920, height: 1080 },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test(
  'シナリオ詳細からプレイ動画のフォームを開き、URL・タイトル・セッション・ネタバレを選んで登録できる',
  {
    tag: [
      '@case:storybook-scenario-video-register',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    const videos = page.getByRole('region', {
      name: 'プレイ動画',
      exact: true,
    });
    const form = page.getByRole('dialog', { name: '動画を登録' });
    const url = form.getByRole('textbox', {
      name: /YouTube かニコニコ動画の URL/,
    });
    const title = form.getByRole('textbox', { name: /タイトル/ });

    // フォームは「キャンセル」と Escape で閉じ、開いたボタンにフォーカスが戻る
    await button(page, '動画を登録').click();
    await expect(url).toBeFocused();
    await form.getByRole('button', { name: 'キャンセル' }).click();
    await expect(form).toBeHidden();
    await expect(button(page, '動画を登録')).toBeFocused();
    await button(page, '動画を登録').click();
    await expect(form).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();

    // 合わない入力は送らず、欄の下に理由を出す
    await button(page, '動画を登録').click();
    await url.fill('https://www.twitch.tv/videos/2049381');
    await form.getByRole('button', { name: '登録する' }).click();
    await expect(
      form.getByText('YouTube かニコニコ動画の、動画の URL を入力してください'),
    ).toBeVisible();
    await expect(form.getByText('タイトルを入力してください')).toBeVisible();

    await url.fill('https://youtu.be/8fKq2LmZx4A?t=10');
    await title.fill('振り返り雑談');
    const session = form.getByRole('combobox', { name: 'セッション' });
    await expect(session).toContainText('深海卓 第2回');
    await session.click();
    await page.getByRole('option', { name: '深海卓 第1回' }).click();
    await expect(session).toContainText('深海卓 第1回');
    const spoiler = form.getByRole('switch', { name: 'ネタバレあり' });
    await form.getByText('ネタバレあり', { exact: true }).click();
    await expect(spoiler).toBeChecked();

    // Story では保存を待つ間（モックの待ち時間）だけ並ぶので、押した直後に行を見る
    const registered = videos
      .getByRole('listitem')
      .filter({ hasText: '振り返り雑談' });
    await form.getByRole('button', { name: '登録する' }).click();
    await expect(
      registered.getByRole('link', { name: /^振り返り雑談（/ }),
    ).toHaveAttribute('href', 'https://www.youtube.com/watch?v=8fKq2LmZx4A');
    await expect(
      registered.getByRole('button', { name: /^ネタバレ表示（.*1件目）$/ }),
    ).toBeVisible();
    await expect(form).toBeHidden();
    await expect(button(page, '動画を登録')).toBeFocused();
  },
);

test(
  '自分が登録したプレイ動画を、確かめてから削除できる',
  {
    tag: [
      '@case:storybook-scenario-video-delete',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, `${VIDEO_SECTION}--participant`);
    const rows = page.getByRole('listitem');
    const remove = button(page, '【CoC】深海より還る声 後編を削除');
    const confirm = page.getByRole('alertdialog', {
      name: 'プレイ動画を削除しますか？',
    });
    await expect(rows).toHaveCount(4);
    await remove.click();
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await expect(remove).toBeFocused();
    await remove.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(rows).toHaveCount(4);

    await remove.click();
    // 押したボタンが行ごと消えるので、同じ位置に来た次の動画へフォーカスが移る。
    // Story では保存を待つ間だけ消えているので、押した直後に見る
    const next = rows.filter({ hasText: '深海卓 感想戦' });
    await confirm.getByRole('button', { name: '一覧から削除' }).click();
    await expect(rows).toHaveCount(3);
    await expect(next).toBeFocused();
    await expect(confirm).toBeHidden();
  },
);

test(
  '動画を登録できたか分からないとき、「一覧を確かめる」でフォームを閉じ、入力を残したまま開き直せる',
  {
    tag: [
      '@case:storybook-scenario-video-check-list',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--video-result-unknown');
    const form = page.getByRole('dialog', { name: '動画を登録' });
    const url = form.getByRole('textbox', {
      name: /YouTube かニコニコ動画の URL/,
    });
    const title = form.getByRole('textbox', { name: /タイトル/ });
    await button(page, '動画を登録').click();
    await url.fill('https://youtu.be/8fKq2LmZx4A');
    await title.fill('振り返り雑談');
    await form.getByRole('button', { name: '登録する' }).click();

    const alert = form.getByRole('alert');
    await expect(
      alert.getByText('動画を登録できたか確認できませんでした'),
    ).toBeVisible();
    await alert.getByRole('button', { name: '一覧を確かめる' }).click();
    await expect(form).toBeHidden();
    await expect(button(page, '動画を登録')).toBeFocused();

    await button(page, '動画を登録').click();
    await expect(alert).toHaveCount(0);
    await expect(url).toHaveValue('https://youtu.be/8fKq2LmZx4A');
    await expect(title).toHaveValue('振り返り雑談');
  },
);
