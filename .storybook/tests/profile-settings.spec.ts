import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

const boxOf = async (locator: Locator) => {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error('表示位置を取得できませんでした');
  return box;
};

const preview = (page: Page) =>
  page.getByRole('region', { name: 'プロフィール設定' });
const form = (page: Page) =>
  page.getByRole('form', { name: 'プロフィールを編集' });

test(
  'PC のプロフィール設定は、見え方の面を左、編集の面を右に並べる',
  {
    tag: [
      '@case:storybook-profile-layout-desktop',
      '@variant:layout-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-profile-設定--default');

    const left = await boxOf(preview(page));
    const right = await boxOf(form(page));
    expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
    // 縦にずれて並んでいれば、上下の範囲が重ならない
    expect(right.y).toBeLessThan(left.y + left.height);
  },
);

test(
  'スマホのプロフィール設定は、見え方のあとに編集を並べ、更新の段を画面の下に固定する',
  {
    tag: [
      '@case:storybook-profile-layout-mobile',
      '@variant:layout-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await openStory(page, 'pages-profile-設定--default-mobile');

    const above = await boxOf(preview(page));
    const below = await boxOf(form(page));
    expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);

    const footer = [
      page.getByText('変更はありません', { exact: true }),
      page.getByRole('button', { name: '変更を取り消す' }),
      page.getByRole('button', { name: '更新する' }),
    ];
    const expectFooterAtBottom = async () => {
      for (const box of await Promise.all(footer.map(boxOf))) {
        expect(box.y).toBeGreaterThan(mobile.height * 0.75);
        expect(box.y + box.height).toBeLessThanOrEqual(mobile.height);
      }
    };
    await expectFooterAtBottom();

    // 途中まで動かしても、段は画面の下に残り、手前に出ている（下のナビが縮んだ分だけ下がる）
    await form(page)
      .getByRole('textbox', { name: '自己紹介' })
      .evaluate((element) =>
        element.scrollIntoView({ block: 'start', behavior: 'instant' }),
      );
    expect((await boxOf(form(page))).y).toBeLessThan(below.y);
    await expectFooterAtBottom();
    await page.getByRole('button', { name: '更新する' }).hover({ trial: true });
  },
);

test(
  '自己紹介が500文字を超えると、エラーの文言が出て、文字数がエラーの色になる',
  {
    tag: [
      '@case:storybook-profile-bio-error',
      '@variant:bio-error-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-profile-設定--default');
    const colorOf = (locator: Locator) =>
      locator.evaluate((element) => getComputedStyle(element).color);
    const bio = form(page).getByRole('textbox', { name: '自己紹介' });
    const count = form(page).getByText(/^\d+ \/ 500$/);

    await bio.fill('あ'.repeat(500));
    await expect(count).toHaveText('500 / 500');
    const normalColor = await colorOf(count);

    await bio.fill('あ'.repeat(501));
    const message = form(page).getByText(
      '自己紹介は500文字以内で入力してください',
    );
    await expect(message).toBeVisible();
    await expect(count).toHaveText('501 / 500');
    const errorColor = await colorOf(message);
    expect(errorColor).not.toBe(normalColor);
    await expect(count).toHaveCSS('color', errorColor);
  },
);
