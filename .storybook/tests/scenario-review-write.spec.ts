import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const REVIEW_SECTION = 'pages-scenarios-詳細-components-reviewsection';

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
  'シナリオ詳細からレビューのフォームを開き、評価と感想を書いて、プレイ済みにするかを選んで投稿できる',
  {
    tag: [
      '@case:storybook-scenario-review-post',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    const reviews = page.getByRole('region', { name: 'レビュー', exact: true });
    const form = page.getByRole('dialog', { name: 'レビューを書く' });
    const confirm = page.getByRole('alertdialog', {
      name: 'プレイ済みにしますか？',
    });
    const star = (count: number) =>
      form.getByRole('radio', { name: `星${count}つ`, exact: true });
    const openComment = form.getByRole('textbox', { name: /^公開コメント/ });
    const spoilerComment = form.getByRole('textbox', {
      name: /^ネタバレを含む感想/,
    });

    // フォームは「キャンセル」と Escape で閉じ、開いたボタンにフォーカスが戻る
    await button(page, 'レビューを書く').click();
    await form.getByRole('button', { name: 'キャンセル' }).click();
    await expect(form).toBeHidden();
    await expect(button(page, 'レビューを書く')).toBeFocused();
    await button(page, 'レビューを書く').click();
    await expect(form).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();

    // 付けた評価は外せる
    await button(page, 'レビューを書く').click();
    await star(2).click();
    await expect(star(2)).toBeChecked();
    await form.getByRole('button', { name: '評価を外す' }).click();
    await expect(star(2)).not.toBeChecked();
    await star(4).click();
    await expect(star(4)).toBeChecked();
    await openComment.fill('余韻の残る終わり方でした。\n\nまた遊びたいです。');
    await spoilerComment.fill('灯台守の正体に驚きました。\n手紙も好きです。');

    // 確認を「キャンセル」と Escape でやめると、書いた内容を残してフォームに戻る
    const submit = form.getByRole('button', { name: '投稿する' });
    await submit.click();
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await submit.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(star(4)).toBeChecked();
    await expect(openComment).toHaveValue(
      '余韻の残る終わり方でした。\n\nまた遊びたいです。',
    );
    await expect(spoilerComment).toHaveValue(
      '灯台守の正体に驚きました。\n手紙も好きです。',
    );

    await submit.click();
    await confirm.getByRole('button', { name: 'プレイ済みにせず投稿' }).click();
    await expect(form).toBeHidden();
    const posted = reviews.getByRole('article').first();
    await expect(posted).toContainText('余韻の残る終わり方でした。');
    await expect(
      posted.getByRole('img', { name: '評価 4 / 5', exact: true }),
    ).toBeVisible();
    await expect(posted.getByText('灯台守の正体に驚きました。')).toHaveCount(0);
    await expect(button(page, 'レビューを書く')).toHaveCount(0);
    // 開いたボタンが消えるので、投稿したレビューへフォーカスが移る
    await expect(posted).toBeFocused();

    // 公開コメントもネタバレを含む感想も、書いたときの改行のまま表示する
    await expect(
      posted.getByText('余韻の残る終わり方でした。'),
    ).toHaveJSProperty(
      'innerText',
      '余韻の残る終わり方でした。\n\nまた遊びたいです。',
    );
    await posted.getByRole('button', { name: '表示する' }).click();
    await expect(
      posted.getByText('灯台守の正体に驚きました。'),
    ).toHaveJSProperty(
      'innerText',
      '灯台守の正体に驚きました。\n手紙も好きです。',
    );
  },
);

test(
  '未プレイのシナリオに「プレイ済みにして投稿」でレビューを投稿できる',
  {
    tag: [
      '@case:storybook-scenario-review-post-played',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // この Story は、開くと投稿まで進み、プレイ済みにするかの確認を出す
    await openStory(page, `${REVIEW_SECTION}--post-not-played`);
    await button(page, 'プレイ済みにして投稿').click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('article').first()).toContainText(
      '余韻の残る終わり方でした。',
    );
  },
);

test(
  '自分のレビューを編集し、確かめてから削除できる',
  {
    tag: [
      '@case:storybook-scenario-review-own',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, `${REVIEW_SECTION}--with-own-review`);
    const cards = page.getByRole('article');
    const edit = button(page, '自分のレビューを編集');
    const remove = button(page, '自分のレビューを削除');
    await expect(edit).toHaveCount(1);
    await expect(remove).toHaveCount(1);

    await edit.click();
    const form = page.getByRole('dialog', { name: 'レビューを編集' });
    const openComment = form.getByRole('textbox', { name: /^公開コメント/ });
    await expect(openComment).toHaveValue(/とても素敵なシナリオでした/);
    await expect(
      form.getByRole('radio', { name: '星5つ', exact: true }),
    ).toBeChecked();
    await openComment.fill('もう一度遊びたくなりました。');
    await form.getByRole('button', { name: '保存する' }).click();
    await expect(form).toBeHidden();
    await expect(cards.first()).toContainText('もう一度遊びたくなりました。');

    // 保存が終わるまでは、次の操作を受け付けない
    await expect(remove).toHaveAttribute('aria-disabled', 'false');
    const confirm = page.getByRole('alertdialog', {
      name: 'レビューを削除しますか？',
    });
    await remove.click();
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await remove.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(cards).toHaveCount(2);

    await remove.click();
    await confirm.getByRole('button', { name: '削除する' }).click();
    await expect(confirm).toBeHidden();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('もふもふ');
    // 押したボタンがカードごと消えるので、同じ位置に来た次のレビューへフォーカスが移る
    await expect(cards.first()).toBeFocused();
    await expect(button(page, 'レビューを書く')).toBeVisible();
  },
);

test(
  '未ログインで「レビューを書く」を押すと、フォームの代わりにログインの案内が開く',
  {
    tag: [
      '@case:storybook-scenario-review-guest',
      '@variant:guest-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--logged-out');
    await button(page, 'レビューを書く').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText(
      'レビューを書くにはログインが必要です。',
    );
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
