import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

/** DM 通知の確認を出す2つの画面。約束がどちらにも当てはまるので、1つのテストで両方を確かめる。 */
const SIGNUP = 'プロフィール設定';
const PROMPT = 'Discordの通知';
const ANSWERS = ['受け取らない', '受け取る'] as const;

const openConsent = async (page: Page, title: string, id: string) => {
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(
    dialog.getByRole('heading', {
      name: 'DiscordのDMで通知を受け取りますか？',
    }),
  ).toBeFocused();
  return dialog;
};

test(
  'DM確認が開いている間、TabとShift+Tabで背後のページへフォーカスが移らない',
  {
    tag: [
      '@case:storybook-dm-consent-focus',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });

    for (const [title, id] of [
      [SIGNUP, 'blocks-signupmodal--step-3-default'],
      [PROMPT, 'layouts-discorddmprompt--default'],
    ] as const) {
      await test.step(title, async () => {
        const dialog = await openConsent(page, title, id);
        const stops = await dialog.getByRole('button').count();
        expect(stops).toBeGreaterThanOrEqual(ANSWERS.length);

        for (const key of ['Tab', 'Shift+Tab']) {
          // 端から先へ進んでも外へ出ないことを見るため、ボタンの数の2周分を押す
          for (let i = 0; i < stops * 2 + 1; i++) {
            await page.keyboard.press(key);
            await expect(dialog.locator(':focus')).toHaveCount(1);
          }
        }
      });
    }
  },
);

test(
  'スマホでもDM確認の説明を最後まで読め、どちらの回答も押せる',
  {
    tag: [
      '@case:storybook-dm-consent-mobile',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 説明が1画面に収まらない、背の低いスマホ
    await page.setViewportSize({ width: 360, height: 560 });

    for (const answer of ANSWERS) {
      await test.step(`${SIGNUP}で「${answer}」を選ぶ`, async () => {
        const dialog = await openConsent(
          page,
          SIGNUP,
          'blocks-signupmodal--step-3-mobile',
        );
        await readToEnd(page, dialog);
        await dialog.getByRole('button', { name: answer, exact: true }).click();
        await expect(
          dialog.getByRole('button', { name: 'はじめる' }),
        ).toBeVisible();
      });
      await test.step(`${PROMPT}で「${answer}」を選ぶ`, async () => {
        const dialog = await openConsent(
          page,
          PROMPT,
          'layouts-discorddmprompt--mobile',
        );
        await readToEnd(page, dialog);
        await dialog.getByRole('button', { name: answer, exact: true }).click();
        await expect(dialog).toBeHidden();
      });
    }
  },
);

/** 説明の最初から最後までを利用者のスクロールで画面に出せ、中身が横にはみ出さないことを確かめる。 */
const readToEnd = async (page: Page, dialog: Locator) => {
  const texts = [
    'スケジュール提出のリマインド',
    '日程確定のリマインド',
    'セッション開始前のお知らせ',
    '受け取らなくても、アプリはすべての機能を使えます。',
  ];
  // いちばん上の質問にマウスを載せる。下の要素に載せると、その時点で送られて最初の項目を通り過ぎる
  await dialog.getByRole('heading', { level: 3 }).hover();
  for (const text of texts) {
    // scrollIntoView は利用者がスクロールできない領域も動かすので、ホイールで送る
    await expect(async () => {
      await page.mouse.wheel(0, 40);
      // 位置の端数で 1 にわずかに届かないことがある
      await expect(dialog.getByText(text)).toBeInViewport({
        ratio: 0.99,
        timeout: 200,
      });
    }).toPass({ timeout: 10_000 });
  }
  // はみ出しは内側のスクロール領域で止まり、ダイアログ自体の幅には表れない
  expect(
    await dialog.evaluate((node) =>
      [node, ...node.querySelectorAll('*')]
        .filter(
          (element) =>
            element === node ||
            ['auto', 'scroll'].includes(getComputedStyle(element).overflowX),
        )
        .filter((element) => element.scrollWidth > element.clientWidth)
        .map((element) => element.outerHTML.slice(0, 80)),
    ),
  ).toEqual([]);
};
