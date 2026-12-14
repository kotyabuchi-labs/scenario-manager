import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { ImportPage } from '../pages/import-page';

/**
 * インポートページ E2Eテスト（認証済みプロジェクトで実行）
 */
test.describe('インポートページ - Tier 1: ページ構造・バリデーション', () => {
  let importPage: ImportPage;

  test.beforeEach(async ({ page }) => {
    importPage = new ImportPage(page);
    await importPage.goto();
  });

  test(
    'ページタイトルが正しい',
    {
      tag: [
        '@case:legacy-auth-scenario-import-title',
        '@variant:page-title',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(page).toHaveURL('/scenarios/import');
      await expect(
        page.getByRole('complementary', {
          name: '取り込みの案内',
          exact: true,
        }),
      ).toBeVisible();
      await expect(page).toHaveTitle(/配布ページから読み込む/);
    },
  );

  test(
    'ページヘッダーが表示される',
    {
      tag: [
        '@case:legacy-auth-scenario-import-heading',
        '@variant:page-heading',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const guide = page.getByRole('complementary', {
        name: '取り込みの案内',
        exact: true,
      });
      await expect(
        guide.getByRole('heading', {
          level: 1,
          name: '配布ページから読み込む',
          exact: true,
        }),
      ).toBeVisible();
    },
  );

  test('URL入力フィールドが表示される', async () => {
    await expect(importPage.urlInput).toBeVisible();
  });

  test(
    '読み込むボタンが表示される',
    {
      tag: [
        '@case:redesign-auth-import-page',
        '@variant:submit-button',
        '@binding:main',
      ],
    },
    async () => {
      await expect(importPage.submitButton).toBeVisible();
    },
  );

  test(
    '対応サイト情報が表示される',
    {
      tag: [
        '@case:legacy-auth-scenario-import-supported-sites',
        '@variant:supported-sites',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sites = page
        .getByRole('complementary', { name: '取り込みの案内', exact: true })
        .getByRole('region', { name: '読み込めるサイト', exact: true });
      await expect(sites.getByText('BOOTH', { exact: true })).toBeVisible();
      await expect(sites.getByText('TALTO', { exact: true })).toBeVisible();
    },
  );

  test('手動入力リンクが表示される', async () => {
    await expect(importPage.manualInputLink).toBeVisible();
  });

  test('手動入力リンクをクリックすると /scenarios/new に遷移する', async ({
    page,
  }) => {
    await importPage.manualInputLink.click();
    await expect(page).toHaveURL(/\/scenarios\/new/);
  });

  test('空URLを送信するとエラーが表示される', async ({ page }) => {
    await importPage.submitButton.click();
    await expect(page.getByText('URLを入力してください')).toBeVisible();
  });

  test('不正なURL形式の場合、ブラウザバリデーションが発火する', async () => {
    await importPage.urlInput.fill('not-a-url');
    await importPage.submitButton.click();
    // type="url" によるブラウザネイティブバリデーション
    const validationMessage = await importPage.urlInput.evaluate(
      (el: HTMLInputElement) => el.validationMessage,
    );
    expect(validationMessage).not.toBe('');
  });

  test('アクセシビリティ違反がない', async ({ page }) => {
    // primary ボタンの白文字コントラスト不足は既知の問題（smoke.spec.ts と同様に除外）
    const results = await new AxeBuilder({ page })
      .include('main')
      .disableRules(['color-contrast'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('インポートページ - Tier 2: URL解析フロー', () => {
  test.describe.configure({ retries: 2 });

  // Tier2 は TALTO/BOOTH へ実アクセスするライブ統合テスト（解析は Server Action で
  // サーバー側 fetch のため page.route では傍受不可）。既定の決定論スイートでは実行せず、
  // E2E_LIVE_IMPORT=1 のときのみ各URL環境変数を有効化する（未設定なら各testがskip）。
  const live = process.env.E2E_LIVE_IMPORT === '1';
  const boothUrl = live ? process.env.E2E_TEST_BOOTH_URL : undefined;
  const taltoUrl = live ? process.env.E2E_TEST_TALTO_URL : undefined;
  const registeredUrl = live ? process.env.E2E_TEST_REGISTERED_URL : undefined;

  let importPage: ImportPage;

  test.beforeEach(async ({ page }) => {
    importPage = new ImportPage(page);
    await importPage.goto();
  });

  test('登録済みURLを送信するとエラーが表示される', async ({ page }) => {
    test.skip(!registeredUrl, 'E2E_TEST_REGISTERED_URL が未設定');
    if (!registeredUrl) return;

    await importPage.submitUrl(registeredUrl);

    await expect(
      page.getByText('このURLのシナリオは既に登録されています'),
    ).toBeVisible();
  });

  test('Booth URL解析後にフォームが表示される', async () => {
    test.skip(!boothUrl, 'E2E_TEST_BOOTH_URL が未設定');
    if (!boothUrl) return;
    test.slow();

    await importPage.submitUrl(boothUrl);
    await importPage.waitForFormStep();

    await expect(importPage.sourceBanner).toContainText('BOOTH');
    await expect(importPage.nameInput).not.toHaveValue('');
  });

  test('TALTO URL解析後にフォームが表示される', async () => {
    test.skip(!taltoUrl, 'E2E_TEST_TALTO_URL が未設定');
    if (!taltoUrl) return;
    test.slow();

    await importPage.submitUrl(taltoUrl);
    await importPage.waitForFormStep();

    await expect(importPage.sourceBanner).toContainText('TALTO');
    await expect(importPage.nameInput).not.toHaveValue('');
  });

  test('TALTO解析後にプレイ人数・時間が表示される', async ({ page }) => {
    test.skip(!taltoUrl, 'E2E_TEST_TALTO_URL が未設定');
    if (!taltoUrl) return;
    test.slow();

    await importPage.submitUrl(taltoUrl);
    await importPage.waitForFormStep();

    // min=null でも readonly 表示 or スライダーとして表示されること
    await expect(page.getByText('プレイ人数').first()).toBeVisible();
    await expect(page.getByText('プレイ時間').first()).toBeVisible();
  });

  test('戻るボタンでURL入力ステップに戻れる', async ({ page }) => {
    test.skip(!boothUrl && !taltoUrl, 'テスト用URL環境変数が未設定');
    const testUrl = boothUrl ?? taltoUrl;
    if (!testUrl) return;
    test.slow();

    await importPage.submitUrl(testUrl);
    await importPage.waitForFormStep();

    await importPage.backButton.click();
    await expect(importPage.urlInput).toBeVisible();
    // 段階が変わったら、URL の段階の見出しへフォーカスが移る
    await expect(
      page.getByRole('heading', { name: '配布ページの URL を貼ってください' }),
    ).toBeFocused();
  });
});

test.describe('インポートページ - Tier 3: URLクエリパラメータ自動解析', () => {
  test.describe.configure({ retries: 2 });

  const boothUrl = process.env.E2E_TEST_BOOTH_URL;

  test('クエリなしでアクセスすると通常のURL入力フローが表示される', async ({
    page,
  }) => {
    const importPage = new ImportPage(page);
    await importPage.goto();

    await expect(importPage.urlInput).toBeVisible();
    await expect(importPage.submitButton).toBeVisible();
    await expect(importPage.loadingIndicator).not.toBeVisible();
  });

  test('有効なBooth URLクエリで自動解析→フォーム表示される', async ({
    page,
  }) => {
    test.skip(!boothUrl, 'E2E_TEST_BOOTH_URL が未設定');
    if (!boothUrl) return;
    test.slow();

    const importPage = new ImportPage(page);
    await importPage.gotoWithUrl(boothUrl);

    // ローディング表示 or 直接フォーム（速い場合）
    await importPage.waitForFormStep();

    await expect(importPage.sourceBanner).toContainText('BOOTH');
    await expect(importPage.nameInput).not.toHaveValue('');
  });

  test('無効なURLクエリで自動解析→エラーバナー + URL入力済み', async ({
    page,
  }) => {
    const invalidUrl = 'https://booth.pm/ja/items/99999999999';

    const importPage = new ImportPage(page);
    await importPage.gotoWithUrl(invalidUrl);

    // エラーが表示されるまで待機（解析には時間がかかる）
    await importPage.autoParseError.waitFor({
      state: 'visible',
      timeout: 30_000,
    });

    // URL入力フィールドにURLがプリフィルされている
    await expect(importPage.urlInput).toHaveValue(invalidUrl);

    // 取り込むボタンで手動リトライ可能
    await expect(importPage.submitButton).toBeEnabled();
  });

  test('対応外ドメインのURLクエリでエラーが表示される', async ({ page }) => {
    const importPage = new ImportPage(page);
    await importPage.gotoWithUrl('https://example.com/page');

    // Server Action の対応サイトバリデーションエラー
    await importPage.autoParseError.waitFor({
      state: 'visible',
      timeout: 30_000,
    });

    // URL入力フィールドにURLがプリフィルされている
    await expect(importPage.urlInput).toHaveValue('https://example.com/page');
  });
});
