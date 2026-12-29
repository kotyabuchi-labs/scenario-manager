import { expect, test } from '@playwright/test';

import { expectStarsUnchangedByPointer } from './readOnlyStars';

import type { Page } from '@playwright/test';

const REVIEW_SECTION =
  'pages-sessions-履歴の詳細-components-sessionreviewsection';

const openStory = async (
  page: Page,
  id: string,
  viewport = { width: 1920, height: 1080 },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const review = page.getByRole('region', {
    name: 'シナリオのレビュー',
    exact: true,
  });
  await expect(review).toBeVisible({ timeout: 30_000 });
  return review;
};

test(
  '過去のセッションの詳細で、評価と感想を書いてレビューを投稿できる',
  {
    tag: [
      '@case:storybook-session-review-post',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, 'pages-sessions-履歴の詳細--default');
    const star = (count: number) =>
      review.getByRole('radio', { name: `星${count}つ`, exact: true });

    // 付けた評価は外せる
    await star(2).click();
    await expect(star(2)).toBeChecked();
    await review.getByRole('button', { name: '評価を外す' }).click();
    await expect(star(2)).not.toBeChecked();
    await star(4).click();
    await expect(star(4)).toBeChecked();
    await review
      .getByRole('textbox', { name: /^公開コメント/ })
      .fill('余韻の残る終わり方でした。');
    await review
      .getByRole('textbox', { name: /^ネタバレを含む感想/ })
      .fill('車掌の正体に驚きました。');
    await review.getByRole('button', { name: '投稿する' }).click();

    // フォームが消えるので、代わりに出たレビューへフォーカスが移る
    const card = review.getByRole('article', { name: 'あなたのレビュー' });
    await expect(card).toBeFocused();
    await expect(card).toContainText('余韻の残る終わり方でした。');
    await expect(review.getByRole('button', { name: '投稿する' })).toBeHidden();
    const stars = card.getByRole('img', { name: '評価 4 / 5', exact: true });
    await expectStarsUnchangedByPointer(stars);
    // 開いているページと同じシナリオや、本人へのリンクは出さない
    await expect(card.getByRole('link')).toHaveCount(0);

    const spoiler = card.getByText('車掌の正体に驚きました。');
    await expect(spoiler).toHaveCount(0);
    await card.getByRole('button', { name: '表示する' }).click();
    await expect(spoiler).toBeFocused();
  },
);

test(
  'プレイ済みにしていないシナリオは、過去のセッションの詳細でもプレイ済みにするかを選んで投稿する',
  {
    tag: [
      '@case:storybook-session-review-post-unplayed',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, `${REVIEW_SECTION}--not-played`);
    const openComment = review.getByRole('textbox', { name: /^公開コメント/ });
    const submit = review.getByRole('button', { name: '投稿する' });
    const confirm = page.getByRole('alertdialog', {
      name: 'プレイ済みにしますか？',
    });
    await openComment.fill('余韻の残る終わり方でした。');

    // 「キャンセル」と Escape でやめると、書いた内容を残してフォームに戻る
    await submit.click();
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await expect(submit).toBeFocused();
    await submit.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(openComment).toHaveValue('余韻の残る終わり方でした。');

    await submit.click();
    await confirm.getByRole('button', { name: 'プレイ済みにせず投稿' }).click();
    const card = review.getByRole('article', { name: 'あなたのレビュー' });
    await expect(confirm).toBeHidden();
    await expect(card).toContainText('余韻の残る終わり方でした。');
    await expect(card).toBeFocused();
  },
);

test(
  '過去のセッションの詳細で「プレイ済みにして投稿」を選んでレビューを投稿できる',
  {
    tag: [
      '@case:storybook-session-review-post-played',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, `${REVIEW_SECTION}--not-played`);
    await review
      .getByRole('textbox', { name: /^公開コメント/ })
      .fill('余韻の残る終わり方でした。');
    await review.getByRole('button', { name: '投稿する' }).click();
    await page.getByRole('button', { name: 'プレイ済みにして投稿' }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(
      review.getByRole('article', { name: 'あなたのレビュー' }),
    ).toContainText('余韻の残る終わり方でした。');
  },
);

test(
  '過去のセッションの詳細で、自分のレビューを編集し、確かめてから削除できる',
  {
    tag: [
      '@case:storybook-session-review-own',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, 'pages-sessions-履歴の詳細--reviewed');
    const card = review.getByRole('article', { name: 'あなたのレビュー' });
    const edit = card.getByRole('button', { name: '自分のレビューを編集' });
    const remove = card.getByRole('button', { name: '自分のレビューを削除' });
    const openComment = review.getByRole('textbox', { name: /^公開コメント/ });
    const saved = /最後まで飽きませんでした/;

    // 「キャンセル」でやめると、書きかけを捨てて元のレビューに戻る
    await edit.click();
    await expect(card).toHaveCount(0);
    await expect(openComment).toHaveValue(saved);
    await expect(
      review.getByRole('radio', { name: '星4つ', exact: true }),
    ).toBeChecked();
    await openComment.fill('書きかけ');
    await review.getByRole('button', { name: 'キャンセル' }).click();
    await expect(card).toContainText(saved);

    await edit.click();
    await openComment.fill('もう一度遊びたくなりました。');
    await review.getByRole('button', { name: '保存する' }).click();
    await expect(card).toContainText('もう一度遊びたくなりました。');

    // 保存が終わるまでは、次の操作を受け付けない
    await expect(remove).toHaveAttribute('aria-disabled', 'false');
    const confirm = page.getByRole('alertdialog', {
      name: 'レビューを削除しますか？',
    });
    await remove.click();
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await expect(remove).toBeFocused();
    await remove.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(card).toBeVisible();

    await remove.click();
    await confirm.getByRole('button', { name: '削除する' }).click();
    await expect(confirm).toBeHidden();
    await expect(card).toHaveCount(0);
    await expect(openComment).toHaveValue('');
    await expect(
      review.getByRole('button', { name: '投稿する' }),
    ).toBeVisible();
    // 押したボタンがカードごと消えるので、代わりに出たフォームへフォーカスが移る
    await expect(
      page.locator(':focus').getByRole('button', { name: '投稿する' }),
    ).toBeVisible();
  },
);

test(
  '過去のセッションの詳細の目次からレビューの節へ移れる',
  {
    tag: [
      '@case:storybook-session-history-toc',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, 'pages-sessions-履歴の詳細--default');
    const item = page
      .getByRole('navigation', { name: '目次' })
      .getByRole('link', { name: 'シナリオのレビュー', exact: true });
    await expect(item).toHaveAttribute('href', '#session-review');
    await item.click();
    await expect(item).toHaveAttribute('aria-current', 'location');
    await expect(review).toBeInViewport();
  },
);

test(
  'スマホでは、過去のセッションの詳細の「目次」からレビューの節へ移れる',
  {
    tag: [
      '@case:storybook-session-history-toc-mobile',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const review = await openStory(page, 'pages-sessions-履歴の詳細--mobile', {
      width: 390,
      height: 844,
    });
    const open = page
      .getByRole('button', { name: '目次', exact: true })
      .filter({ visible: true });
    const toc = page.getByRole('dialog', { name: '目次' });
    const item = toc.getByRole('link', { name: 'シナリオのレビュー' });
    await open.click();
    await toc.getByRole('button', { name: '目次を閉じる' }).click();
    await expect(toc).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await expect(item).toHaveAttribute('href', '#session-review');
    await item.click();
    await expect(toc).toBeHidden();
    await expect(review).toBeInViewport();
    await open.click();
    await expect(item).toHaveAttribute('aria-current', 'location');
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
