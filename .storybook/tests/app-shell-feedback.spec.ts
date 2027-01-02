import { expect, test } from '@playwright/test';

import { chooseQuickAction, getMenuButton, openShell } from './appShell';
import { finishMockActions, pauseMockActions } from './pauseMockActions';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const TITLE = '残り席の数を目立たせたい';
const DESCRIPTION = '空きのある募集を見落とします。';

const getDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'フィードバックを送る', exact: true });
const getTitle = (page: Page) =>
  getDialog(page).getByRole('textbox', { name: /^タイトル/ });
const getDescription = (page: Page) =>
  getDialog(page).getByRole('textbox', { name: /^詳細/ });
const getListLink = (page: Page) =>
  getDialog(page).getByRole('link', {
    name: 'みんなのフィードバックを見る',
    exact: true,
  });

/**
 * ダイアログが開ききるのを待つ。スマホのシートは動きを止めた設定でも下からせり上がり、
 * 途中で押すと、ずれて別の場所に当たる。高さの端数で 1 にならないことがあるので、0.99 で見る。
 */
const expectDialogSettled = (page: Page) =>
  expect(getDialog(page)).toBeInViewport({ ratio: 0.99 });

const openFromMenu = async (page: Page) => {
  await chooseQuickAction(page, 'フィードバック');
  await expectDialogSettled(page);
};
const getHeaderButton = (page: Page) =>
  page
    .getByRole('banner')
    .getByRole('button', { name: 'フィードバックを送る', exact: true });

/** フィードバックのダイアログを開く3つの入口。置かれている部品が別なので、入口ごとに確かめる */
const ENTRANCES = [
  {
    entrance: 'header',
    title: 'PCのヘッダー',
    variant: 'desktop',
    viewport: desktop,
    open: (page: Page) => getHeaderButton(page).click(),
    getOpener: getHeaderButton,
  },
  {
    entrance: 'menu-desktop',
    title: 'PCのクイック操作',
    variant: 'desktop',
    viewport: desktop,
    open: openFromMenu,
    getOpener: getMenuButton,
  },
  {
    entrance: 'menu-mobile',
    title: 'スマホのクイック操作',
    variant: 'mobile',
    viewport: mobile,
    open: openFromMenu,
    getOpener: getMenuButton,
  },
] as const;

const fillTexts = async (page: Page) => {
  await getTitle(page).fill(TITLE);
  await getDescription(page).fill(DESCRIPTION);
};

const expectTextsKept = async (page: Page) => {
  await expect(getTitle(page)).toHaveValue(TITLE);
  await expect(getDescription(page)).toHaveValue(DESCRIPTION);
};

const expectEmptyForm = async (page: Page) => {
  await expect(getTitle(page)).toHaveValue('');
  await expect(getDescription(page)).toHaveValue('');
  await expect(
    getDialog(page).getByRole('radio', { name: '機能要望', exact: true }),
  ).toBeChecked();
};

for (const {
  entrance,
  title,
  variant,
  viewport,
  open,
  getOpener,
} of ENTRANCES) {
  test.describe(title, () => {
    // 「この要素を選ぶ」は指で選んだときだけ出る
    test.use({ hasTouch: true });

    test(
      `${title}から開いたフィードバックに、種類・画像・画面の要素を付け外しでき、書いた内容が残る`,
      {
        tag: [
          `@case:storybook-shell-feedback-attach-${entrance}`,
          `@variant:${variant}`,
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await openShell(page, 'feedback-section', viewport);
        await open(page);
        const dialog = getDialog(page);
        await expect(dialog).toBeVisible();

        await test.step('種類・タイトル・詳細を入れる', async () => {
          await dialog.getByText('画面・操作性', { exact: true }).click();
          await expect(
            dialog.getByRole('radio', { name: '画面・操作性', exact: true }),
          ).toBeChecked();
          await fillTexts(page);
        });

        await test.step('スクリーンショットを添付して外す', async () => {
          const file = await page.request.get('/storybook/scenario-umibe.jpg');
          await dialog.locator('input[type="file"]').setInputFiles({
            name: '募集一覧.jpg',
            mimeType: 'image/jpeg',
            buffer: await file.body(),
          });
          const preview = dialog.getByRole('img', {
            name: '添付するスクリーンショット',
          });
          await expect(preview).toBeVisible();
          await dialog
            .getByRole('button', { name: 'スクリーンショットを外す' })
            .click();
          await expect(preview).toBeHidden();
        });

        const startButton = dialog.getByRole('button', {
          name: '画面の要素を選ぶ',
          exact: true,
        });
        const guide = page.getByRole('region', {
          name: '要素の選択',
          exact: true,
        });
        const selected = dialog.getByRole('region', {
          name: '選んだ要素',
          exact: true,
        });

        await test.step('要素を選ぶのをやめると、書いた内容のまま戻る', async () => {
          await startButton.click();
          await expect(guide).toBeVisible();
          await expect(dialog).toBeHidden();
          await guide
            .getByRole('button', { name: 'キャンセル', exact: true })
            .click();
          await expectDialogSettled(page);
          await expect(guide).toBeHidden();
          await expect(selected).toBeHidden();
          await expectTextsKept(page);
        });

        await test.step('案内を上へ移し、指で選んだ要素を決める', async () => {
          await startButton.click();
          await guide.getByRole('button', { name: '案内を上へ移す' }).click();
          await expect(
            guide.getByRole('button', { name: '案内を下へ移す' }),
          ).toBeVisible();
          const box = await guide.boundingBox();
          if (box === null) throw new Error('案内が見えません');
          expect(box.y + box.height).toBeLessThan(viewport.height / 2);
          await guide.getByRole('button', { name: '案内を下へ移す' }).click();
          await expect(
            guide.getByRole('button', { name: '案内を上へ移す' }),
          ).toBeVisible();
          const returned = await guide.boundingBox();
          expect(returned?.y).toBeGreaterThan(viewport.height / 2);

          await page
            .getByRole('heading', { name: 'フィードバック', exact: true })
            .tap();
          await guide
            .getByRole('button', { name: 'この要素を選ぶ', exact: true })
            .tap();
          await expect(
            selected.getByText('フィードバック', { exact: true }),
          ).toBeVisible();
          await expectDialogSettled(page);
          await expectTextsKept(page);
        });

        await test.step('選んだ要素を外す', async () => {
          await selected
            .getByRole('button', { name: '選んだ要素を外す' })
            .click();
          await expect(selected).toBeHidden();
          await expect(startButton).toBeFocused();
        });
      },
    );
  });

  test(
    `${title}から開いたフィードバックは、どの閉じ方でも次に開くと空に戻る`,
    {
      tag: [
        `@case:storybook-shell-feedback-close-${entrance}`,
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openShell(page, 'feedback-section', viewport);
      await open(page);

      for (const { name, close } of [
        {
          name: 'キャンセル',
          close: () =>
            getDialog(page)
              .getByRole('button', { name: 'キャンセル', exact: true })
              .click(),
        },
        { name: 'Esc', close: () => page.keyboard.press('Escape') },
        {
          name: 'みんなのフィードバックを見る',
          close: async () => {
            await expect(getListLink(page)).toHaveAttribute(
              'href',
              '/feedback',
            );
            await getListLink(page).click();
          },
        },
      ]) {
        await test.step(name, async () => {
          await fillTexts(page);
          await getDialog(page)
            .getByText('画面・操作性', { exact: true })
            .click();
          await close();
          await expect(getDialog(page)).toBeHidden();
          await expect(getOpener(page)).toBeFocused();
          await open(page);
          await expectEmptyForm(page);
        });
      }
    },
  );

  test(
    `${title}から開いたフィードバックを送ると、送った投稿へ移れる`,
    {
      tag: [
        `@case:storybook-shell-feedback-send-${entrance}`,
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openShell(page, 'feedback-section', viewport);
      await open(page);
      const dialog = getDialog(page);
      const send = dialog.getByRole('button', {
        name: '送信する',
        exact: true,
      });

      await test.step('空のままでは送れず、足りない入力を知らせる', async () => {
        await send.click();
        await expect(getTitle(page)).toHaveAttribute('aria-invalid', 'true');
        await expect(getDescription(page)).toHaveAttribute(
          'aria-invalid',
          'true',
        );
      });

      await test.step('送ると、フォームの代わりに結果と投稿へのリンクが出る', async () => {
        await fillTexts(page);
        await send.click();
        await expect(
          dialog
            .getByRole('status')
            .filter({ hasText: 'フィードバックを送信しました。' }),
        ).toBeVisible();
        await expect(getTitle(page)).toHaveCount(0);
      });

      await test.step('「投稿を見る」を押すとダイアログが閉じる', async () => {
        const link = dialog.getByRole('link', {
          name: '投稿を見る',
          exact: true,
        });
        // 投稿の ID は画面が作る ULID
        await expect(link).toHaveAttribute(
          'href',
          /^\/feedback\/[0-9A-Z]{26}$/,
        );
        await link.click();
        await expect(dialog).toBeHidden();
      });
    },
  );

  test(
    `${title}から開いたフィードバックが送れないとき、上限か直前の投稿を示す`,
    {
      tag: [
        `@case:storybook-shell-feedback-rejected-${entrance}`,
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const dialog = getDialog(page);

      await test.step('1日の上限なら、一覧へのリンクを出す', async () => {
        await openShell(page, 'feedback-rate-limited', viewport);
        await open(page);
        await expect(
          dialog.getByRole('status').filter({
            hasText: 'フィードバックを送れるのは1日10件までです。',
          }),
        ).toBeVisible();
        await expect(getTitle(page)).toHaveCount(0);
        await expect(getListLink(page)).toHaveAttribute('href', '/feedback');
        await getListLink(page).click();
        await expect(dialog).toBeHidden();
      });

      await test.step('直前の投稿とほぼ同じなら、入力を残してその投稿へのリンクを出す', async () => {
        await openShell(page, 'feedback-duplicate-post', viewport);
        await open(page);
        await fillTexts(page);
        await dialog
          .getByRole('button', { name: '送信する', exact: true })
          .click();
        const link = dialog.getByRole('alert').getByRole('link', {
          name: '募集一覧でシステムを2つ選ぶと、1件も出なくなる （新しいタブで開く）',
          exact: true,
        });
        await expect(link).toHaveAttribute(
          'href',
          '/feedback/01KDTB0000000000000000000A',
        );
        await expect(link).toHaveAttribute('target', '_blank');
        await expectTextsKept(page);
      });
    },
  );

  test(
    `${title}から開いたフィードバックを送れなかったとき、理由を知らせて入力を残し、もう一度送れる`,
    {
      tag: [
        `@case:storybook-shell-feedback-failures-${entrance}`,
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openShell(page, 'feedback-failures', viewport);
      await open(page);
      await fillTexts(page);
      const dialog = getDialog(page);
      const alert = dialog.getByRole('alert');
      const send = dialog.getByRole('button', {
        name: '送信する',
        exact: true,
      });
      const pending = dialog.getByRole('button', { name: /送信中/ });

      await test.step('応答を待つ間は重ねて送れず、失敗すると入力が残る', async () => {
        await pauseMockActions(page);
        await send.click();
        // 重ねて送っていれば、次の失敗の文が先に出る
        await expect(pending).toHaveAttribute('aria-disabled', 'true');
        await pending.click({ force: true });
        await getTitle(page).press('Enter');
        await finishMockActions(page);
        await expect(alert).toHaveText('フィードバックを送れませんでした');
        await expectTextsKept(page);
      });

      await test.step('登録が無ければ、登録をお願いする', async () => {
        await send.click();
        await expect(alert).toContainText(
          'はじめにプロフィールの登録をお願いします',
        );
        await expectTextsKept(page);
      });

      await test.step('利用者を確認できなければ、ログインの案内ではなく理由を出す', async () => {
        await send.click();
        await expect(alert).toHaveText(
          'フィードバックを送れませんでした。利用者を確認できませんでした',
        );
        await expect(
          page.getByRole('dialog', { name: 'ログイン / 新規登録' }),
        ).toHaveCount(0);
        await expectTextsKept(page);
      });

      await test.step('応答が届かなければ、待ったあとで確認できなかったことを知らせ、送り直せる', async () => {
        await send.click();
        await expect(pending).toBeVisible();
        await expect(alert).toHaveText(
          'サーバーに接続できず、フィードバックを送れたか確認できませんでした',
          { timeout: 15_000 },
        );
        await expectTextsKept(page);
        await send.click();
        await expect(
          dialog
            .getByRole('status')
            .filter({ hasText: 'フィードバックを送信しました。' }),
        ).toBeVisible();
      });
    },
  );
}
