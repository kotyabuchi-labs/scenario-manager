import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const smartphone = { width: 390, height: 844 };

const TITLE = '残り席の数を目立たせたい';
const DESCRIPTION = '空きのある募集を見落とします。';
const GUIDE_TEXT = 'フィードバックに添える要素を';

const getDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'フィードバックを送る', exact: true });
const getGuide = (page: Page) =>
  page.getByRole('region', { name: '要素の選択', exact: true });
const getHighlight = (page: Page) => page.getByTestId('element-highlight');
const getSelected = (page: Page) =>
  getDialog(page).getByRole('region', { name: '選んだ要素', exact: true });
const getStartButton = (page: Page) =>
  getDialog(page).getByRole('button', {
    name: '画面の要素を選ぶ',
    exact: true,
  });

const openStory = async (
  page: Page,
  viewport: { width: number; height: number },
  id = 'blocks-feedbackmodal--pick-element',
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

/** 種類・題名・詳細・スクリーンショットを書きかけにする */
const fillDraft = async (page: Page) => {
  const dialog = getDialog(page);
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.getByText('画面・操作性', { exact: true }).click();
  await dialog.getByRole('textbox', { name: /^タイトル/ }).fill(TITLE);
  await dialog.getByRole('textbox', { name: /^詳細/ }).fill(DESCRIPTION);
  const screenshot = await page.request.get('/storybook/scenario-umibe.jpg');
  await dialog.locator('input[type="file"]').setInputFiles({
    name: '募集一覧.jpg',
    mimeType: 'image/jpeg',
    buffer: await screenshot.body(),
  });
  await expect(
    dialog.getByRole('img', { name: '添付するスクリーンショット' }),
  ).toBeVisible();
};

const expectDraftKept = async (page: Page) => {
  const dialog = getDialog(page);
  await expect(
    dialog.getByRole('radio', { name: '画面・操作性', exact: true }),
  ).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toHaveValue(
    TITLE,
  );
  await expect(dialog.getByRole('textbox', { name: /^詳細/ })).toHaveValue(
    DESCRIPTION,
  );
  await expect(
    dialog.getByRole('img', { name: '添付するスクリーンショット' }),
  ).toBeVisible();
};

const startPicking = async (page: Page) => {
  await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
  await getStartButton(page).click();
  await expect(getGuide(page)).toBeVisible();
  await expect(getDialog(page)).toBeHidden();
};

/** 枠が要素をちょうど囲んでいるか */
const expectHighlighted = async (page: Page, element: Locator) => {
  await expect(async () => {
    const frame = await getHighlight(page).boundingBox();
    const target = await element.boundingBox();
    if (frame === null || target === null) throw new Error('枠がありません');
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(frame[key] - target[key])).toBeLessThanOrEqual(1);
    }
  }).toPass({ timeout: 5000 });
};

test(
  '「画面の要素を選ぶ」で元の画面と案内が出て、キャンセルか Esc で書きかけのままダイアログに戻る',
  {
    tag: [
      '@case:storybook-feedback-element-start-cancel',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await fillDraft(page);

    for (const cancel of ['ボタン', 'Esc'] as const) {
      await test.step(`始めると元の画面と案内が見え、${cancel}で戻る`, async () => {
        await startPicking(page);
        await expect(
          page.getByRole('heading', { name: '募集', exact: true }),
        ).toBeVisible();
        const guide = getGuide(page);
        await expect(guide.getByRole('status')).toContainText(GUIDE_TEXT);
        const cancelButton = guide.getByRole('button', {
          name: 'キャンセル',
          exact: true,
        });
        await expect(cancelButton).toBeFocused();

        if (cancel === 'ボタン') await cancelButton.click();
        else await page.keyboard.press('Escape');

        await expect(getDialog(page)).toBeVisible();
        await expect(guide).toBeHidden();
        await expect(getSelected(page)).toBeHidden();
        await expectDraftKept(page);
        await expect(getStartButton(page)).toBeFocused();
      });
    }
  },
);

test(
  'マウスを重ねた要素に枠と文言か種類が出て、スクロールしても枠が要素に付いていく',
  {
    tag: [
      '@case:storybook-feedback-element-hover',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await startPicking(page);

    await test.step('文言のある要素には文言が出る', async () => {
      const heading = page.getByRole('heading', { name: '募集', exact: true });
      await heading.hover();
      await expectHighlighted(page, heading);
      await expect(getHighlight(page)).toHaveText('募集');
    });

    await test.step('文言の無い要素には種類が出る', async () => {
      const empty = page.getByTestId('empty-area');
      await empty.hover();
      await expectHighlighted(page, empty);
      await expect(getHighlight(page)).toHaveText('まとまり');
    });

    await test.step('内側の領域をスクロールすると、枠が要素に付いていく', async () => {
      const list = page.getByRole('region', {
        name: '募集の一覧',
        exact: true,
      });
      const row = list.getByText('募集 3', { exact: true });
      await row.hover();
      await expectHighlighted(page, row);
      await list.evaluate((area) => area.scrollBy(0, 30));
      await expectHighlighted(page, row);
    });

    await test.step('案内に重ねると枠が消える', async () => {
      await getGuide(page).getByRole('status').hover();
      await expect(getHighlight(page)).toBeHidden();
    });
  },
);

test(
  '要素をクリックすると選ばれ、画面の移動もボタンの操作も起きずに書きかけのダイアログへ戻る',
  {
    tag: [
      '@case:storybook-feedback-element-click',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await fillDraft(page);
    const url = page.url();
    const targets = [
      {
        name: 'ボタンの中のアイコン',
        locate: () => page.getByTestId('apply-icon'),
        label: '参加を申し込む',
        kind: 'ボタン',
      },
      {
        name: 'リンクの中の文字',
        locate: () => page.getByTestId('detail-text'),
        label: '募集の詳細を見る',
        kind: 'リンク',
      },
      {
        name: '押せないボタン',
        locate: () => page.getByRole('button', { name: '締め切りました' }),
        label: '締め切りました',
        kind: 'ボタン',
      },
    ];

    for (const { name, locate, label, kind } of targets) {
      await test.step(`${name}をクリックする`, async () => {
        await startPicking(page);
        // 選んでいる間は押せない部品にイベントが当たらないので、位置を指定して押す
        const box = await locate().boundingBox();
        if (box === null) throw new Error(`${name}が見えません`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

        const selected = getSelected(page);
        await expect(selected).toBeVisible();
        await expect(selected.getByText(label, { exact: true })).toBeVisible();
        await expect(selected.getByText(kind, { exact: true })).toBeVisible();
        await expectDraftKept(page);
        expect(page.url()).toBe(url);
        await expect(page.getByText('申し込みの回数: 0')).toHaveCount(1);
        await expect(
          selected.getByRole('button', { name: '選んだ要素を外す' }),
        ).toBeFocused();
        await selected
          .getByRole('button', { name: '選んだ要素を外す' })
          .click();
        await expect(getStartButton(page)).toBeFocused();
      });
    }
  },
);

test(
  'キーボードだけで、Tab で移った要素に枠が付き、Enter でその要素が選ばれる',
  {
    tag: [
      '@case:storybook-feedback-element-keyboard',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
    await getStartButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(getGuide(page)).toBeVisible();
    await expect(getDialog(page)).toBeHidden();
    await expect(
      getGuide(page).getByRole('button', { name: 'キャンセル', exact: true }),
    ).toBeFocused();

    // やめたときは入口のボタンに戻り、そこからもう一度始められる
    await page.keyboard.press('Escape');
    await expect(getDialog(page)).toBeVisible();
    await expect(getStartButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(getDialog(page)).toBeHidden();
    await expect(
      getGuide(page).getByRole('button', { name: 'キャンセル', exact: true }),
    ).toBeFocused();

    const apply = page.getByRole('button', { name: '参加を申し込む' });
    await page.keyboard.press('Tab');
    await expect(apply).toBeFocused();
    await expectHighlighted(page, apply);
    const link = page.getByRole('link', { name: '募集の詳細を見る' });
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expectHighlighted(page, link);

    await page.keyboard.press('Enter');
    const selected = getSelected(page);
    await expect(selected).toBeVisible();
    await expect(selected.getByText('募集の詳細を見る')).toBeVisible();
    const remove = selected.getByRole('button', { name: '選んだ要素を外す' });
    await expect(remove).toBeFocused();
    await expect(remove).toHaveAccessibleDescription('募集の詳細を見る リンク');
  },
);

test.describe('スマホ', () => {
  test.use({ hasTouch: true });

  test(
    'タップした要素に枠が付き、別の要素をタップすると枠が移り、「この要素を選ぶ」で決まる',
    {
      tag: [
        '@case:storybook-feedback-element-touch',
        '@variant:pick-390',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, smartphone);
      await startPicking(page);
      const guide = getGuide(page);
      const confirm = guide.getByRole('button', {
        name: 'この要素を選ぶ',
        exact: true,
      });
      await expect(confirm).toBeHidden();

      const heading = page.getByRole('heading', { name: '募集', exact: true });
      await heading.tap();
      await expectHighlighted(page, heading);
      await expect(confirm).toBeVisible();
      await expect(guide.getByRole('status')).toContainText('募集');
      await expect(getDialog(page)).toBeHidden();

      const apply = page.getByRole('button', { name: '参加を申し込む' });
      await apply.tap();
      await expectHighlighted(page, apply);
      await expect(guide.getByRole('status')).toContainText('参加を申し込む');

      await confirm.tap();
      const selected = getSelected(page);
      await expect(selected).toBeVisible();
      await expect(selected.getByText('参加を申し込む')).toBeVisible();
      await expect(page.getByText('申し込みの回数: 0')).toHaveCount(1);
    },
  );

  test(
    '「案内を上へ移す」を押すと案内が上に移り、隠れていた下のナビの項目を選べる',
    {
      tag: [
        '@case:storybook-feedback-element-guide-move',
        '@variant:pick-390',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, smartphone, 'pages-sessions-一覧--mobile');
      await page
        .getByRole('button', { name: 'メニューを開く' })
        .click({ timeout: 30_000 });
      await page
        .getByRole('region', { name: 'クイック操作' })
        .getByRole('button', { name: 'フィードバック', exact: true })
        .click();
      await startPicking(page);

      const guide = getGuide(page);
      const sessions = page
        .getByRole('navigation', { name: 'モバイルナビゲーション' })
        .getByRole('link', { name: 'セッション', exact: true });
      const getBox = async (locator: Locator) => {
        const box = await locator.boundingBox();
        if (box === null) throw new Error('要素が見えません');
        return box;
      };
      const navigation = await getBox(sessions);
      const before = await getBox(guide);
      // はじめは、案内がナビの項目に重なっている
      expect(before.y).toBeLessThan(navigation.y + navigation.height);
      expect(before.y + before.height).toBeGreaterThan(navigation.y);

      await guide.getByRole('button', { name: '案内を上へ移す' }).tap();
      await expect(
        guide.getByRole('button', { name: '案内を下へ移す' }),
      ).toBeVisible();
      const after = await getBox(guide);
      expect(after.y + after.height).toBeLessThan(smartphone.height / 2);

      await sessions.tap();
      await expectHighlighted(page, sessions);
      await guide.getByRole('button', { name: 'この要素を選ぶ' }).tap();
      const selected = getSelected(page);
      await expect(selected.getByText('セッション')).toBeVisible();
      await expect(selected.getByText('リンク', { exact: true })).toBeVisible();
    },
  );
});
