import { expect, test } from '@playwright/test';
import { isNil } from 'ramda';

import { closeLoginPrompt } from './closeLoginPrompt';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };

/** 1x1 の透明な PNG。サムネイルの選択に使う */
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const name = 'シナリオを登録';
  // Story の play がログインの案内を先に開くと、フォームは読み上げの対象から外れるので、外れていても見つける
  await expect(
    page.getByRole('form', { name, includeHidden: true }),
  ).toBeVisible({ timeout: 30_000 });
  return page.getByRole('form', { name });
};

test(
  'シナリオ登録の入力欄・選択・タグ・サムネイル・目次を操作でき、入力が一覧のプレビューに映る',
  {
    tag: [
      '@case:storybook-scenario-new-inputs',
      '@variant:empty-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const form = await openStory(page, 'pages-scenarios-作成--default');
    const sidebar = page.getByRole('complementary', {
      name: 'シナリオ登録の案内',
      exact: true,
    });
    const preview = page.getByRole('complementary', {
      name: '一覧での見え方',
      exact: true,
    });

    await test.step('一覧に戻る・キャンセル・利用規約のリンクの行き先', async () => {
      await expect(
        sidebar.getByRole('link', { name: '一覧に戻る', exact: true }),
      ).toHaveAttribute('href', '/scenarios');
      await expect(
        form.getByRole('link', { name: 'キャンセル', exact: true }),
      ).toHaveAttribute('href', '/scenarios');
      const terms = form.getByRole('link', {
        name: /^利用規約\s*（新しいタブで開く）$/,
      });
      await expect(terms).toHaveAttribute('href', '/terms');
      await expect(terms).toHaveAttribute('target', '_blank');
    });

    await test.step('目次の項目を押すと、その節まで表示が移り、今いる節になる', async () => {
      const toc = sidebar.getByRole('navigation', {
        name: '目次',
        exact: true,
      });
      await expect(toc.getByRole('link')).toHaveText([
        /^基本/,
        /^概要とタグ/,
        /^プレイ条件/,
        /^配布/,
      ]);
      // 押す前から見えている節では表示が移ったことを確かめられないので、
      // 画面を低くして、押す節がいつも画面の外にある順に回る。
      const viewport = page.viewportSize();
      if (isNil(viewport)) throw new Error('画面の大きさを取得できません');
      await page.setViewportSize({ width: viewport.width, height: 600 });
      for (const [name, href] of [
        ['配布', '#distribute'],
        ['基本', '#basic'],
        ['プレイ条件', '#play'],
        ['概要とタグ', '#overview'],
      ] as const) {
        const item = toc.getByRole('link', { name: new RegExp(name) });
        const heading = form.getByRole('heading', { name, exact: true });
        await expect(heading).not.toBeInViewport();
        await expect(item).toHaveAttribute('href', href);
        await expect(item).not.toHaveAttribute('aria-current', 'location');
        await item.click();
        await expect(item).toHaveAttribute('aria-current', 'location');
        await expect(heading).toBeInViewport();
      }
      await page.setViewportSize(viewport);
    });

    await test.step('必須の3項目を入れると、登録ボタンが押せる状態になる', async () => {
      // 足りない項目の案内は画面に出さず、登録ボタンの説明として読み上げる
      const submit = form.getByRole('button', { name: '登録する' });
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
      await expect(submit).toHaveAccessibleDescription(
        /^シナリオ名・ゲームシステム・ハンドアウト形式を入力してください/,
      );

      await form
        .getByRole('textbox', { name: 'シナリオ名', exact: true })
        .fill('潮騒の向こうへ');
      await expect(
        preview.getByRole('heading', { name: '潮騒の向こうへ', level: 3 }),
      ).toBeVisible();

      await form.getByRole('combobox', { name: 'ゲームシステム' }).click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: 'クトゥルフ神話TRPG' })
        .click();
      await expect(preview.getByText('クトゥルフ神話TRPG')).toBeVisible();

      const handout = form.getByRole('radiogroup', {
        name: 'ハンドアウト形式',
      });
      await handout.locator('label').filter({ hasText: '秘匿' }).click();
      await expect(handout.getByRole('radio', { name: /秘匿/ })).toBeChecked();
      await expect(submit).toHaveAccessibleDescription(
        /^必須項目はすべて入力済みです/,
      );
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
    });

    await test.step('作者名と概要を入力でき、概要の文字数が数えられる', async () => {
      const author = form.getByRole('textbox', { name: '作者名', exact: true });
      await author.fill('白波書房');
      await expect(author).toHaveValue('白波書房');

      await form
        .getByRole('textbox', { name: 'シナリオ概要', exact: true })
        .fill('灯台の明かりが消えた夜');
      await expect(form.getByText(/^11 \/ \d+$/)).toBeVisible();
    });

    await test.step('タグを押すと選ばれ、プレビューに出る', async () => {
      const chip = form.getByRole('button', { name: 'ホラー', exact: true });
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await expect(preview.getByText('ホラー')).toHaveCount(0);
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(preview.getByText('ホラー')).toBeVisible();
    });

    await test.step('プレイ人数とプレイ時間を入力すると、プレビューに出る', async () => {
      await form.getByLabel('最小プレイ人数', { exact: true }).fill('3');
      await expect(preview.getByText('3人〜')).toBeVisible();
      await form.getByLabel('最大プレイ人数', { exact: true }).fill('5');
      await expect(preview.getByText('3〜5人')).toBeVisible();

      await form
        .getByLabel('最小プレイ時間（時間）', { exact: true })
        .fill('4');
      await expect(preview.getByText('4時間〜')).toBeVisible();
      await form
        .getByLabel('最大プレイ時間（時間）', { exact: true })
        .fill('6');
      await expect(preview.getByText('4〜6時間')).toBeVisible();
    });

    await test.step('配布URLの外枠を押すと入力欄に入り、入力できる', async () => {
      const url = form.getByRole('textbox', { name: '配布URL', exact: true });
      // リンクのアイコンは装飾（aria-hidden）なので名前で押せない。外枠の左端
      // （アイコンの位置）を押し、枠の mouse-down が入力欄へフォーカスを移すことを確かめる
      await url.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(url).toBeFocused();
      await url.fill('https://example.com/scenario');
      await expect(url).toHaveValue('https://example.com/scenario');
    });

    await test.step('サムネイル画像を選ぶとプレビューになり、外すと選ぶボタンに戻る', async () => {
      await form.locator('input[type="file"]').setInputFiles({
        name: 'cover.png',
        mimeType: 'image/png',
        buffer: tinyPng,
      });
      const remove = form.getByRole('button', {
        name: 'サムネイル画像を外す',
        exact: true,
      });
      await expect(remove).toBeVisible();
      await remove.click();
      await expect(remove).toHaveCount(0);
      await expect(
        form.getByRole('button', { name: '画像を選ぶ' }),
      ).toBeFocused();
    });
  },
);

test(
  '重複で登録できなかったとき、重なった欄の下に登録済みのシナリオへのリンクが出る',
  {
    tag: [
      '@case:storybook-scenario-new-duplicate',
      '@variant:duplicate-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    for (const { story, field } of [
      { story: 'duplicate', field: 'シナリオ名' },
      { story: 'duplicate-url', field: '配布URL' },
    ]) {
      const form = await openStory(page, `pages-scenarios-作成--${story}`);
      // 送信は Story の play が行う
      const link = form.getByRole('link', { name: /登録済みのシナリオを見る/ });
      await expect(link).toBeVisible({ timeout: 15_000 });
      await expect(link).toHaveAttribute('href', '/scenarios/registered');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(
        form.getByRole('textbox', { name: field, exact: true }),
      ).toHaveAttribute('aria-invalid', 'true');
    }
  },
);

test(
  '入力済みのシナリオ登録フォームを送信すると登録中になって押せず、ログイン切れの案内を閉じると送信のボタンに戻る',
  {
    tag: [
      '@case:storybook-scenario-new-submit',
      '@variant:submitting-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 送信中の Story は登録の Action が終わらないので、待ち時間に左右されずに送信中を確かめられる
    const form = await openStory(page, 'pages-scenarios-作成--submitting');
    const submit = form.getByRole('button', { name: /登録中/ });
    // 送信は Story の play が行うので、その終わりを手本と同じ長さで待つ
    await expect(submit).toBeVisible({ timeout: 15_000 });
    await expect(submit).toHaveAttribute('aria-disabled', 'true');

    await openStory(page, 'pages-scenarios-作成--login-expired');
    await closeLoginPrompt(page);
    await expect(
      form.getByRole('button', { name: '登録する', exact: true }),
    ).toBeFocused();
  },
);
