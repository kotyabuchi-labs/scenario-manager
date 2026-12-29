import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const STORY = 'pages-sessions-詳細-components-participantssection';
const BUTTON = 'キャラシの登録を促す';

const openStory = async (page: Page, name: string) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`${STORY}--${name}`)}&viewMode=story`,
  );
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
  return page.getByRole('region', { name: '参加者', exact: true });
};

/** 画面の上部に出るメッセージ（SystemMessage）。読み上げの領域の中を文言で探す。 */
const topMessage = (page: Page, text: string) =>
  page.locator('[aria-live="polite"]').getByText(text, { exact: true });

test(
  'キャラシの登録を促すボタンは GM と作成者にだけ出る',
  {
    tag: [
      '@case:storybook-request-character-sheets-visibility',
      '@variant:roles-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('GM・作成者には出る', async () => {
      const section = await openStory(page, 'default');
      await expect(
        section.getByRole('button', { name: BUTTON, exact: true }),
      ).toBeVisible();
    });

    for (const name of ['as-participant', 'guest']) {
      await test.step(`${name} には出ない`, async () => {
        const section = await openStory(page, name);
        await expect(
          section.getByRole('heading', { name: '参加者', exact: true }),
        ).toBeVisible();
        await expect(
          section.getByRole('button', { name: BUTTON, exact: true }),
        ).toHaveCount(0);
      });
    }
  },
);

test(
  'キャラシの登録を促すと、送ったことを画面の上部に出す',
  {
    tag: [
      '@case:storybook-request-character-sheets-sent',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const section = await openStory(page, 'default');
    await section.getByRole('button', { name: BUTTON, exact: true }).click();
    await expect(topMessage(page, 'キャラシの登録を促しました')).toBeVisible();
  },
);

test(
  '未登録のプレイヤーがいないと、ボタンを押せない状態で出し、理由を添える',
  {
    tag: [
      '@case:storybook-request-character-sheets-no-targets',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const section = await openStory(page, 'all-sheets-registered');
    const button = section.getByRole('button', { name: BUTTON, exact: true });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAccessibleDescription(
      'キャラシが未登録のプレイヤーはいません',
    );
    await expect(
      section.getByText('キャラシが未登録のプレイヤーはいません', {
        exact: true,
      }),
    ).toBeVisible();
    await button.click({ force: true });
    // 画面の上部のメッセージには、必ず閉じるボタンが付く
    await expect(
      page.getByRole('button', { name: '閉じる', exact: true }),
    ).toHaveCount(0);
  },
);

test(
  '同じ日の2回目に押すと、今日はもう送ったことを出す',
  {
    tag: [
      '@case:storybook-request-character-sheets-once-per-day',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const section = await openStory(page, 'remind-already-sent');
    await section.getByRole('button', { name: BUTTON, exact: true }).click();
    await expect(topMessage(page, '今日はもう送りました')).toBeVisible();
  },
);

test(
  '促す操作が失敗すると、画面の上部に送れなかったことを出す',
  {
    tag: [
      '@case:storybook-request-character-sheets-error',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const section = await openStory(page, 'remind-failed');
    await section.getByRole('button', { name: BUTTON, exact: true }).click();
    await expect(
      topMessage(page, 'キャラシの登録を促せませんでした'),
    ).toBeVisible();
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
