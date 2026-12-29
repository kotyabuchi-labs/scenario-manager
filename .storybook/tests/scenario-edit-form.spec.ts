import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { closeLoginPrompt } from './closeLoginPrompt';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };
const PAGE_STORY = 'pages-scenarios-編集';
const DETAIL_PATH = '/scenarios/scenario-seaside';

const openStory = async (page: Page, story: string, viewport = desktop) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  // Storybook のアドオンも表示のたびに同じページで axe を流す。AxeBuilder と重なると
  // 「Axe is already running」で落ちるので、アドオンの自動の検査を止めて開く。
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`${PAGE_STORY}--${story}`)}&viewMode=story&globals=a11y.manual:!true`,
  );
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

const editForm = (page: Page) =>
  page.getByRole('form', { name: 'シナリオを編集' });

test(
  'シナリオの編集で今の内容を直せて、直した内容が一覧のプレビューに映る',
  {
    tag: [
      '@case:storybook-scenario-edit-inputs',
      '@variant:filled-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'with-image');
    const form = editForm(page);
    await expect(form).toBeVisible({ timeout: 30_000 });
    const sidebar = page.getByRole('complementary', {
      name: 'シナリオ編集の案内',
      exact: true,
    });
    const preview = page.getByRole('complementary', {
      name: '一覧での見え方',
      exact: true,
    });

    await test.step('詳細に戻る・キャンセル・利用規約のリンクの行き先', async () => {
      await expect(
        sidebar.getByRole('link', { name: 'シナリオ詳細に戻る', exact: true }),
      ).toHaveAttribute('href', DETAIL_PATH);
      await expect(
        form.getByRole('link', { name: 'キャンセル', exact: true }),
      ).toHaveAttribute('href', DETAIL_PATH);
      const terms = form.getByRole('link', {
        name: /^利用規約\s*（新しいタブで開く）$/,
      });
      await expect(terms).toHaveAttribute('href', '/terms');
      await expect(terms).toHaveAttribute('target', '_blank');
    });

    await test.step('目次の項目を押すと、今いる節になる', async () => {
      const item = sidebar
        .getByRole('navigation', { name: '目次', exact: true })
        .getByRole('link', { name: /配布/ });
      await expect(item).toHaveAttribute('href', '#distribute');
      await expect(item).not.toHaveAttribute('aria-current', 'location');
      await item.click();
      await expect(item).toHaveAttribute('aria-current', 'location');
    });

    await test.step('シナリオ名・ゲームシステム・ハンドアウト形式を直せる', async () => {
      await form
        .getByRole('textbox', { name: 'シナリオ名', exact: true })
        .fill('直した名前');
      await expect(
        preview.getByRole('heading', { name: '直した名前', level: 3 }),
      ).toBeVisible();

      const system = form.getByRole('combobox', { name: 'ゲームシステム' });
      await expect(system).toContainText('クトゥルフ神話TRPG');
      await system.click();
      const option = page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasNotText: 'クトゥルフ神話TRPG', visible: true })
        .first();
      const name = (await option.innerText()).trim();
      await option.click();
      await expect(preview.getByText(name, { exact: true })).toBeVisible();

      const handout = form.getByRole('radiogroup', {
        name: 'ハンドアウト形式',
      });
      await expect(handout.getByRole('radio', { name: /公開/ })).toBeChecked();
      await handout.locator('label').filter({ hasText: '秘匿' }).click();
      await expect(handout.getByRole('radio', { name: /秘匿/ })).toBeChecked();
    });

    await test.step('作者名・概要・タグを直せる', async () => {
      const author = form.getByRole('textbox', { name: '作者名', exact: true });
      await expect(author).toHaveValue('白波書房');
      await author.fill('潮見');
      await expect(author).toHaveValue('潮見');

      await form
        .getByRole('textbox', { name: 'シナリオ概要', exact: true })
        .fill('灯台の明かりが消えた夜');
      await expect(form.getByText(/^11 \/ \d+$/)).toBeVisible();

      const chip = form.getByRole('button', { name: 'ホラー', exact: true });
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(preview.getByText('ホラー')).toBeVisible();
    });

    await test.step('プレイ人数とプレイ時間を直せる', async () => {
      await expect(preview.getByText('2〜3人')).toBeVisible();
      await form.getByLabel('最大プレイ人数', { exact: true }).fill('5');
      await expect(preview.getByText('2〜5人')).toBeVisible();
      await form.getByLabel('最小プレイ人数', { exact: true }).fill('4');
      await expect(preview.getByText('4〜5人')).toBeVisible();

      await expect(preview.getByText('2〜3時間')).toBeVisible();
      await form
        .getByLabel('最大プレイ時間（時間）', { exact: true })
        .fill('8');
      await expect(preview.getByText('2〜8時間')).toBeVisible();
      await form
        .getByLabel('最小プレイ時間（時間）', { exact: true })
        .fill('6');
      await expect(preview.getByText('6〜8時間')).toBeVisible();
    });

    await test.step('配布URLの外枠を押すと入力欄に入り、直せる', async () => {
      const url = form.getByRole('textbox', { name: '配布URL', exact: true });
      // 外枠の左端（リンクのアイコンの位置）を押す
      await url.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(url).toBeFocused();
      await url.fill('https://example.com/fixed');
      await expect(url).toHaveValue('https://example.com/fixed');
    });

    await test.step('今の表紙の画像を外せる', async () => {
      const remove = form.getByRole('button', {
        name: 'サムネイル画像を外す',
        exact: true,
      });
      await remove.click();
      await expect(remove).toHaveCount(0);
      await expect(
        form.getByRole('button', { name: '画像を選ぶ' }),
      ).toBeFocused();
    });
  },
);

test(
  'シナリオの編集を保存すると保存中になって押せず、ログイン切れの案内を閉じると保存のボタンに戻り、重複すると登録済みのシナリオへのリンクが出る',
  {
    tag: [
      '@case:storybook-scenario-edit-submit',
      '@variant:results-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('保存中', async () => {
      await openStory(page, 'submitting');
      const submit = editForm(page).getByRole('button', { name: /保存中/ });
      await expect(submit).toBeVisible({ timeout: 15_000 });
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
    });

    await test.step('ログイン切れ', async () => {
      await openStory(page, 'login-expired');
      await closeLoginPrompt(page);
      await expect(
        editForm(page).getByRole('button', { name: '保存する', exact: true }),
      ).toBeFocused();
    });

    for (const { story, field } of [
      { story: 'duplicate-name', field: 'シナリオ名' },
      { story: 'duplicate-url', field: '配布URL' },
    ])
      await test.step(`${field}の重複`, async () => {
        await openStory(page, story);
        const form = editForm(page);
        const link = form.getByRole('link', {
          name: /登録済みのシナリオを見る/,
        });
        await expect(link).toBeVisible({ timeout: 15_000 });
        await expect(link).toHaveAttribute('href', '/scenarios/registered');
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(
          form.getByRole('textbox', { name: field, exact: true }),
        ).toHaveAttribute('aria-invalid', 'true');
      });
  },
);

test(
  'シナリオを編集できない利用者には詳細に戻るリンクを、未ログインの利用者にはログインの案内を出す',
  {
    tag: [
      '@case:storybook-scenario-edit-denied',
      '@variant:denied-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('編集できない利用者', async () => {
      await openStory(page, 'denied');
      await expect(
        page.getByRole('link', { name: 'シナリオ詳細に戻る', exact: true }),
      ).toHaveAttribute('href', DETAIL_PATH);
      await expect(editForm(page)).toHaveCount(0);
    });

    await test.step('未ログイン', async () => {
      await openStory(page, 'guest');
      const main = page.getByRole('main');
      const dialog = page.getByRole('dialog', {
        name: 'ログイン / 新規登録',
        exact: true,
      });
      // 開いた直後に案内のダイアログが自動で開くので、閉じてから画面を確かめる
      await expect(dialog).toContainText(
        'シナリオを編集するにはログインが必要です',
      );
      await dialog.getByRole('button', { name: 'あとで', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(
        main.getByRole('link', { name: 'トップへ戻る', exact: true }),
      ).toHaveAttribute('href', '/');
      await main
        .getByRole('button', { name: 'ログイン / 新規登録', exact: true })
        .click();
      await expect(dialog).toBeVisible();
    });
  },
);

for (const { variant, viewport } of [
  { variant: 'desktop', viewport: desktop },
  { variant: 'mobile', viewport: mobile },
]) {
  test(
    `シナリオの編集の画面に、色のコントラストを除くアクセシビリティ違反が無い（${viewport.width}px）`,
    {
      tag: [
        '@case:storybook-scenario-edit-a11y',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      for (const { story, ready } of [
        { story: 'with-image', ready: 'シナリオを編集' },
        { story: 'validation-error', ready: 'シナリオ名は必須です' },
        { story: 'duplicate-name', ready: /登録済みのシナリオを見る/ },
        { story: 'denied', ready: 'シナリオを編集' },
      ])
        await test.step(story, async () => {
          await openStory(page, story, viewport);
          await expect(
            page.getByText(ready).filter({ visible: true }).first(),
          ).toBeVisible({ timeout: 15_000 });
          const { violations } = await new AxeBuilder({ page })
            .include('main')
            .disableRules(['color-contrast'])
            .analyze();
          expect(violations).toEqual([]);
        });
    },
  );
}

// CIの変更影響分析と部分選択を実測するための実験用コメント。
