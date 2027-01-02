import { expect, type Page, test } from '@playwright/test';

const AUTHORIZE_PATH = '/auth/v1/authorize';

/** 画面幅でログイン方式が変わる（PC=ポップアップ、スマホ=同じタブで遷移）。 */
const isMobileWidth = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

test(
  '未ログインでトップの3か所からログインの案内を開いてDiscordの認可へ進み、ロゴと「まずは見てみる」で移動できる',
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

    const places = [
      {
        label: 'ヘッダー',
        button: 'ログイン',
        scope: () => page.getByRole('banner'),
      },
      {
        label: 'ヒーロー',
        button: 'はじめる',
        scope: () =>
          page.getByRole('region', { name: /TRPGセッションを\s*もっと快適に/ }),
      },
      {
        label: '締めくくり',
        button: 'はじめる',
        scope: () =>
          page.getByRole('region', { name: 'さあ、はじめよう', exact: true }),
      },
    ];

    for (const { label, button, scope } of places) {
      await test.step(`${label}の「${button}」からDiscordの認可へ進む`, async () => {
        await page.goto('/');
        await scope()
          .getByRole('button', { name: button, exact: true })
          .click();
        const choice = page
          .getByRole('dialog', { name: 'ログイン / 新規登録', exact: true })
          .getByRole('button', { name: 'Discordで続ける', exact: true });
        await expect(choice).toBeVisible();

        const request = context.waitForEvent('request', (r) =>
          r.url().includes(AUTHORIZE_PATH),
        );
        const popup = isMobileWidth(page) ? null : page.waitForEvent('popup');
        await choice.click();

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
  'サービスについてのページから、フィードバックへ移動できる',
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
  },
);
