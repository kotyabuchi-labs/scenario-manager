import { expect, scenarioCreateTest as test } from '../fixtures/test';
import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenarioNewPage } from '../pages/scenario-new-page';
import { ScenariosPage } from '../pages/scenarios-page';

import type { Page } from '@playwright/test';

const SYSTEM = 'E2EテストシステムB';
const IMAGE_URL =
  'https://pub-f95dd6b93a8642b39889342b87ba0852.r2.dev/scenarios/e2e-cover.png';
const COVER = {
  name: 'cover.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  ),
};
/** 配信する画像。小さすぎると、読み込めても寸法が 0 と数えられる */
const DELIVERED_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"/>';
const DETAIL_URL = /\/scenarios\/[0-9A-HJKMNP-TV-Z]{26}$/;

/**
 * 画像の保存先は専用の環境に無いので、アップロードの返事と画像の配信だけを差し替える。
 * 保存そのものは統合テスト（scenario-image-upload）で確かめる。
 */
const stubImageStorage = async (page: Page) => {
  const uploads: string[] = [];
  await page.route('**/api/upload', async (route) => {
    uploads.push(route.request().method());
    await route.fulfill({
      json: { url: IMAGE_URL, key: 'scenarios/e2e-cover.png' },
    });
  });
  await page.route(
    (url) =>
      url.pathname === '/_next/image' &&
      url.searchParams.get('url') === IMAGE_URL,
    (route) =>
      route.fulfill({ contentType: 'image/svg+xml', body: DELIVERED_IMAGE }),
  );
  return uploads;
};

const requiredOf = (name: string) => ({
  name,
  system: SYSTEM,
  handout: '秘匿',
});

test(
  '登録したシナリオが一覧に出て、詳細に入力した内容がすべて表示される',
  {
    tag: [
      '@case:scenario-create-persists',
      '@variant:creator',
      '@binding:main',
    ],
  },
  async ({ scenarioCreateFixture: { tagName }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const form = new ScenarioNewPage(page);
    const detail = new ScenarioDetailPage(page);
    const list = new ScenariosPage(page);
    const name = `深海より還る声 ${tagName}`;

    await form.goto();
    await form.fillRequired(requiredOf(name));
    await form.textbox('作者名').fill('潮見');
    await form.textbox('シナリオ概要').fill('港町で起きた失踪事件を追う。');
    await form.form.getByRole('button', { name: tagName }).click();
    await form.number('最小プレイ人数').fill('3');
    await form.number('最大プレイ人数').fill('5');
    await form.number('最小プレイ時間（時間）').fill('4');
    await form.number('最大プレイ時間（時間）').fill('6');
    await form.textbox('配布URL').fill(`https://example.com/${tagName}`);
    await form.submitButton.click();
    await expect(page).toHaveURL(DETAIL_URL);
    const detailPath = new URL(page.url()).pathname;

    await test.step('画面の中の移動で一覧を開くと、登録したシナリオがある', async () => {
      await page
        .getByRole('navigation')
        .getByRole('link', { name: 'シナリオ', exact: true })
        .filter({ visible: true })
        .click();
      await expect(page).toHaveURL((url) => url.pathname === '/scenarios');
      const card = list.scenarioCards.filter({ hasText: name });
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute('href', new RegExp(`^${detailPath}`));
      await card.click();
      await expect(page).toHaveURL((url) => url.pathname === detailPath);
    });

    await test.step('詳細を開き直しても、入力した内容がすべて表示される', async () => {
      await detail.goto(detailPath.split('/').at(-1) ?? '');
      await expect(detail.title).toHaveText(name);
      for (const [label, value] of [
        ['システム', SYSTEM],
        ['作者', '潮見'],
        ['ハンドアウト', '秘匿HO'],
        ['プレイ人数', '3〜5人'],
        ['想定時間', '4〜6時間'],
      ] as const)
        await expect(detail.value(label)).toHaveText(value);
      await expect(
        detail.article.getByText('港町で起きた失踪事件を追う。'),
      ).toBeVisible();
      await expect(
        detail.article.getByText(tagName, { exact: true }),
      ).toBeVisible();
      await expect(detail.value('配布').getByRole('link')).toHaveAttribute(
        'href',
        `https://example.com/${tagName}`,
      );
    });
  },
);

test(
  '表紙の画像を選んで登録すると、詳細にその画像が表示される',
  {
    tag: [
      '@case:scenario-create-thumbnail',
      '@variant:creator',
      '@binding:main',
    ],
  },
  async ({ scenarioCreateFixture: { tagName }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const uploads = await stubImageStorage(page);
    const form = new ScenarioNewPage(page);
    const detail = new ScenarioDetailPage(page);

    await form.goto();
    await form.fillRequired(requiredOf(`表紙のある話 ${tagName}`));
    await form.selectImage(COVER);
    await form.submitButton.click();
    await expect(page).toHaveURL(DETAIL_URL);
    expect(uploads).toEqual(['POST']);

    await page.reload();
    await expect(detail.title).toHaveText(`表紙のある話 ${tagName}`);
    await expect
      .poll(() =>
        detail.coverImage.evaluate((image: HTMLImageElement) => ({
          // 読み込みを始めるまでは currentSrc が空
          source: new URL(image.currentSrc || image.baseURI).searchParams.get(
            'url',
          ),
          isLoaded: image.complete && image.naturalWidth > 0,
        })),
      )
      .toEqual({ source: IMAGE_URL, isLoaded: true });
  },
);

test(
  '選んだ画像を外して登録すると、画像の無いシナリオになる',
  {
    tag: [
      '@case:scenario-create-thumbnail-removed',
      '@variant:creator',
      '@binding:main',
    ],
  },
  async ({ scenarioCreateFixture: { tagName }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const uploads = await stubImageStorage(page);
    const form = new ScenarioNewPage(page);
    const detail = new ScenarioDetailPage(page);

    await form.goto();
    await form.fillRequired(requiredOf(`表紙の無い話 ${tagName}`));
    await form.selectImage(COVER);
    await form.removeImageButton.click();
    await expect(form.imagePreview).toHaveCount(0);
    await form.submitButton.click();
    await expect(page).toHaveURL(DETAIL_URL);
    expect(uploads).toEqual([]);

    await page.reload();
    await expect(detail.title).toHaveText(`表紙の無い話 ${tagName}`);
    await expect(detail.coverImage).toHaveCount(0);
  },
);

test(
  '「キャンセル」と「一覧に戻る」は、入力の途中でも登録せずに一覧へ移る',
  {
    tag: ['@case:scenario-create-cancel', '@variant:creator', '@binding:main'],
  },
  async ({ scenarioCreateFixture: { tagName, findCreated }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const form = new ScenarioNewPage(page);
    const list = new ScenariosPage(page);
    const name = `やめた話 ${tagName}`;

    for (const link of [form.cancelLink, form.backLink]) {
      await form.goto();
      await form.fillRequired(requiredOf(name));
      await link.click();
      await expect(page).toHaveURL((url) => url.pathname === '/scenarios');
      await expect(list.listPane).toBeVisible();
      expect(await findCreated()).toEqual([]);
    }
  },
);

test(
  '合うシナリオが無い一覧の登録ダイアログから登録ページ・読み込みページへ移ると、ダイアログが閉じている',
  {
    tag: ['@case:scenario-create-entry', '@variant:creator', '@binding:main'],
  },
  async ({ scenarioCreateFixture: { tagName }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const list = new ScenariosPage(page);
    const dialog = page.getByRole('dialog', {
      name: 'シナリオを登録',
      exact: true,
    });

    for (const [link, pathname] of [
      ['手動で入力', '/scenarios/new'],
      ['URLから読み込む', '/scenarios/import'],
    ] as const) {
      await list.goto(`?q=${encodeURIComponent(`無い話 ${tagName}`)}`);
      await page.getByRole('button', { name: 'シナリオを登録する' }).click();
      await dialog.getByRole('link', { name: link }).click();
      await expect(page).toHaveURL((url) => url.pathname === pathname);
      await expect(dialog).toHaveCount(0);
    }
  },
);
