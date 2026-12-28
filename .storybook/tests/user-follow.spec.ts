import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, story: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`pages-users-詳細--${story}`)}&viewMode=story`,
  );
};

test(
  '自分のページで、フォロワーの一覧をキーボードだけで開き、確認してから外せる',
  {
    tag: [
      '@case:storybook-user-follow-people',
      '@variant:own-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'own-profile');
    const followingButton = page.getByRole('button', {
      name: '1 フォロー中',
      exact: true,
    });
    const followersButton = page.getByRole('button', {
      name: '4 フォロワー',
      exact: true,
    });
    const following = page.getByRole('dialog', {
      name: 'フォロー中 1人',
      exact: true,
    });
    const followers = page.getByRole('dialog', {
      name: 'フォロワー 4人',
      exact: true,
    });
    const confirm = page.getByRole('alertdialog', {
      name: '雨宮さんをフォロワーから外しますか？',
      exact: true,
    });
    const rowMenu = followers.getByRole('button', {
      name: '雨宮さんの操作',
      exact: true,
    });
    const removeItem = page.getByRole('menuitem', {
      name: 'フォロワーから外す',
      exact: true,
    });
    const startRemoving = async () => {
      await rowMenu.click();
      await removeItem.click();
      await expect(confirm).toBeVisible();
    };
    await expect(followersButton).toBeVisible({ timeout: 30_000 });

    await test.step('フォロー中の一覧には、名前のリンクだけが並び、閉じるボタンで閉じる', async () => {
      await followingButton.click();
      await expect(
        following.getByRole('link', { name: 'あおい', exact: true }),
      ).toHaveAttribute('href', '/users/follow-aoi');
      await expect(
        following.getByRole('button', { name: /さんの操作$/ }),
      ).toHaveCount(0);
      await following
        .getByRole('button', { name: '閉じる', exact: true })
        .click();
      await expect(following).toHaveCount(0);
      await expect(followingButton).toBeFocused();
    });

    await test.step('フォロワーの一覧は、Esc で閉じると押したボタンに戻る', async () => {
      await followersButton.focus();
      await page.keyboard.press('Enter');
      await expect(followers.getByRole('listitem')).toHaveCount(4);
      await expect(
        followers.getByRole('link', { name: '雨宮', exact: true }),
      ).toHaveAttribute('href', '/users/follow-amamiya');
      await page.keyboard.press('Escape');
      await expect(followers).toHaveCount(0);
      await expect(followersButton).toBeFocused();
    });

    await test.step('確認を「キャンセル」か Esc でやめると、一覧に戻る', async () => {
      await followersButton.click();
      await rowMenu.focus();
      await page.keyboard.press('Enter');
      await expect(removeItem).toHaveAttribute('data-highlighted', '');
      // 表示より少しあとにフォーカスが移る。移る前のキーはメニューに届かない
      await expect(page.getByRole('menu')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(confirm).toBeVisible();
      await confirm
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(confirm).toHaveCount(0);
      await expect(followers).toBeVisible();
      await expect(rowMenu).toBeFocused();
      await startRemoving();
      await page.keyboard.press('Escape');
      await expect(confirm).toHaveCount(0);
      await expect(followers).toBeVisible();
    });

    await test.step('「外す」を押すと確認が閉じ、フォーカスは一覧の閉じるボタンに移る', async () => {
      await startRemoving();
      await confirm.getByRole('button', { name: '外す', exact: true }).click();
      await expect(confirm).toHaveCount(0);
      await expect(followers).toBeVisible();
      await expect(
        followers.getByRole('button', { name: '閉じる', exact: true }),
      ).toBeFocused();
    });
  },
);

test(
  'フォローの一覧を読み込めなくても、人数の代わりの印から開いて読み込み直せる',
  {
    tag: [
      '@case:storybook-user-follow-load-failed',
      '@variant:own-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'follow-load-failed');
    const button = page.getByRole('button', {
      name: '— フォロワー',
      exact: true,
    });
    await expect(button).toBeVisible({ timeout: 30_000 });
    await button.click();
    const dialog = page.getByRole('dialog', {
      name: 'フォロワー',
      exact: true,
    });
    await expect(dialog.getByRole('alert')).toContainText(
      'フォロワーを読み込めませんでした',
    );
    const retry = dialog.getByRole('button', { name: '再試行', exact: true });
    await retry.click();
    await expect(retry).toBeVisible();
    await expect(dialog.getByRole('alert')).toBeVisible();
  },
);

test(
  'フォロー中の主催者のページには、フォロワーのみの募集が印つきで並び、フォローはキーボードでやめられる',
  {
    tag: [
      '@case:storybook-user-follow-organizer',
      '@variant:followed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'followed');
    const follow = page.getByRole('button', {
      name: /^しおりさんをフォロー(する|中)$/,
    });
    await expect(follow).toHaveText('フォロー中', { timeout: 30_000 });
    const card = page
      .getByRole('region', { name: '主催中の募集', exact: true })
      .getByRole('article')
      .filter({ hasText: '月蝕の灯台守 新規PL募集' });
    await expect(
      card.getByText('フォロワーのみ', { exact: true }),
    ).toBeVisible();
    await expect(card.getByRole('link')).toHaveAttribute(
      'href',
      '/recruitments/recruitment-lighthouse',
    );

    await follow.focus();
    await page.keyboard.press('Space');
    await expect(follow).toHaveText('フォローする');
    await expect(follow).toBeFocused();
  },
);
