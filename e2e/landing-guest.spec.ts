import { expect, type Page, test } from '@playwright/test';

const AUTHORIZE_PATH = '/auth/v1/authorize';

/** 画面幅でログイン方式が変わる（PC=ポップアップ、スマホ=同じタブで遷移）。 */
const isMobileWidth = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

test(
  '未ログインでトップの3か所のログインからDiscordの認可へ進み、ロゴと「まずは見てみる」で移動できる',
  {
    tag: ['@case:landing-guest-entry', '@variant:guest', '@binding:main'],
  },
  async ({ page, context }) => {
    // 外部の認可画面へは出さず、要求の内容だけを確かめる。
    await context.route(`**${AUTHORIZE_PATH}**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<title>authorize</title>',
      }),
    );

    const login = { name: 'Discordでログイン', exact: true } as const;
    const places = [
      { label: 'ヘッダー', scope: () => page.getByRole('banner') },
      {
        label: 'ヒーロー',
        scope: () =>
          page.getByRole('region', { name: /TRPGセッションを\s*もっと快適に/ }),
      },
      {
        label: '締めくくり',
        scope: () =>
          page.getByRole('region', { name: 'さあ、はじめよう', exact: true }),
      },
    ];

    for (const { label, scope } of places) {
      await test.step(`${label}のログインでDiscordの認可へ進む`, async () => {
        await page.goto('/');
        const button = scope().getByRole('button', login);
        await expect(button).toBeVisible();

        const request = context.waitForEvent('request', (r) =>
          r.url().includes(AUTHORIZE_PATH),
        );
        const popup = isMobileWidth(page) ? null : page.waitForEvent('popup');
        await button.click();

        const url = new URL((await request).url());
        expect(url.searchParams.get('provider')).toBe('discord');
        expect(url.searchParams.get('redirect_to')).toMatch(
          /\/auth\/callback$/,
        );
        if (popup) {
          // PC はポップアップで開き、元のトップは残る。
          await (await popup).close();
          await expect(page).toHaveURL('/');
        } else {
          await expect(page).toHaveURL((u) => u.pathname === AUTHORIZE_PATH);
        }
      });
    }

    await test.step('「まずは見てみる」でシナリオ一覧へ進み、ロゴでトップへ戻る', async () => {
      await page.goto('/');
      await page
        .getByRole('link', { name: 'まずは見てみる', exact: true })
        .click();
      await expect(page).toHaveURL('/scenarios');

      await page.goto('/');
      await page
        .getByRole('banner')
        .getByRole('link', { name: 'シナプレ管理くん', exact: true })
        .click();
      await expect(page).toHaveURL('/');
      await expect(
        page.getByRole('heading', { level: 1, name: /TRPGセッションを/ }),
      ).toBeVisible();
    });
  },
);

test(
  'サービスについてのページから、フィードバックとシナリオ一覧へ移動できる',
  {
    tag: ['@case:about-page-links', '@variant:guest', '@binding:main'],
  },
  async ({ page }) => {
    await page.goto('/about');
    await page
      .getByRole('link', { name: 'フィードバックを見る', exact: true })
      .click();
    await expect(page).toHaveURL('/feedback');
    // 未ログインではフィードバックの前にログインの案内を出す。
    await expect(
      page.getByRole('dialog', { name: 'ログイン / 新規登録', exact: true }),
    ).toBeVisible();

    await page.goto('/about');
    // 同名の機能カードが先にあるため、本文末尾のボタン型リンクを押す。
    await page
      .getByRole('link', { name: 'シナリオを探す', exact: true })
      .last()
      .click();
    await expect(page).toHaveURL('/scenarios');
  },
);
