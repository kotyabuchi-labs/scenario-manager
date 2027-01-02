import { expect, test } from '@playwright/test';

import { mockFeedbackElement } from '../../src/app/(main)/feedback/__mocks__/feedbackDetailMocks';

import type { Page } from '@playwright/test';

const openElementInfo = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(
    `/iframe.html?id=${encodeURIComponent('pages-feedback-詳細--as-moderator')}&viewMode=story`,
  );
  const element = page
    .getByRole('region', { name: '管理者設定', exact: true })
    .getByRole('region', { name: '選ばれた要素', exact: true });
  await expect(element).toBeVisible({ timeout: 30_000 });
  return element;
};

test(
  '運営の管理者設定に、選んだ時点の要素の画像が全体の収まる大きさで表示される',
  {
    tag: [
      '@case:storybook-feedback-element-image',
      '@variant:moderator-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const element = await openElementInfo(page);
    const image = element.getByRole('img', {
      name: '選ばれた要素とその周りの見た目',
      exact: true,
    });

    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute(
      'src',
      mockFeedbackElement.imageUrl ?? '',
    );
    await expect
      .poll(() =>
        image.evaluate((node) =>
          node instanceof HTMLImageElement ? node.naturalWidth : 0,
        ),
      )
      .toBeGreaterThan(0);
    // 枠からはみ出したり切れたりせず、元の縦横の比のまま見えること
    const { shown, natural, overflow } = await image.evaluate((node) => {
      if (!(node instanceof HTMLImageElement) || node.parentElement === null)
        throw new Error('画像がありません');
      const box = node.getBoundingClientRect();
      const frame = node.parentElement.getBoundingClientRect();
      return {
        shown: box.width / box.height,
        natural: node.naturalWidth / node.naturalHeight,
        overflow: Math.max(
          frame.left - box.left,
          box.right - frame.right,
          frame.top - box.top,
          box.bottom - frame.bottom,
        ),
      };
    });
    expect(shown).toBeCloseTo(natural, 1);
    expect(overflow).toBeLessThanOrEqual(0);
  },
);

test(
  '運営が画像か「拡大」を押すと、その画像だけが新しいタブで開く',
  {
    tag: [
      '@case:storybook-feedback-element-image-open',
      '@variant:moderator-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const element = await openElementInfo(page);
    const openers = [
      element.getByRole('link', { name: /^拡大/ }),
      element.getByRole('img', {
        name: '選ばれた要素とその周りの見た目',
        exact: true,
      }),
    ];
    for (const opener of openers) {
      const opened = page.waitForEvent('popup');
      await opener.click();
      const tab = await opened;
      await expect(tab).toHaveURL(
        new RegExp(`${mockFeedbackElement.imageUrl}$`),
      );
      await tab.close();
    }
  },
);

test(
  '運営は、選ばれた要素の CSS セレクタをコピーできる',
  {
    tag: [
      '@case:storybook-feedback-element-copy',
      '@variant:moderator-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
    const element = await openElementInfo(page);

    await element
      .getByRole('button', { name: 'CSS セレクタをコピー', exact: true })
      .click();
    await expect(
      element.getByText('コピーしました', { exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      mockFeedbackElement.selector,
    );
  },
);

test(
  '選んだ時点の画像を読み込めないときは、代わりの文と要素のほかの情報が出る',
  {
    tag: [
      '@case:storybook-feedback-element-image-error',
      '@variant:moderator-image-error-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.route(`**${mockFeedbackElement.imageUrl}`, (route) =>
      route.abort(),
    );
    const element = await openElementInfo(page);

    // 画像は画面に入る手前まで読み込まれない（loading="lazy"）
    await element.scrollIntoViewIfNeeded();
    await expect(
      element.getByText('見た目の画像を表示できません', { exact: true }),
    ).toBeVisible();
    await expect(element.getByRole('img')).toBeHidden();
    for (const text of [
      mockFeedbackElement.label ?? '',
      'リンク',
      '左から 500 ・ 上から 188',
      '674 × 159',
      mockFeedbackElement.selector,
    ])
      await expect(element.getByText(text, { exact: true })).toBeVisible();
  },
);
