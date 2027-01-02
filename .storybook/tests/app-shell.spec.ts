import { expect, test } from '@playwright/test';

import {
  chooseQuickAction,
  getMenuButton,
  getQuickActions,
  openShell,
} from './appShell';
import { finishMockActions, pauseMockActions } from './pauseMockActions';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const tablet = { width: 820, height: 1180 };
const mobile = { width: 390, height: 844 };

const LOGIN_TITLE = 'ログイン / 新規登録';
const HOME_LOGIN_MESSAGE = 'ホームを見るにはログインが必要です。';

const getDialog = (page: Page, name: string) =>
  page.getByRole('dialog', { name, exact: true });
const getMessage = (page: Page, text: string) =>
  page.getByRole('heading', { name: text, exact: true });
const getBrand = (area: Locator) =>
  area.getByRole('link', { name: 'シナプレ管理くん', exact: true });

/** ログインの案内が開くことを確かめ、次の操作のために閉じる */
const expectLoginPrompt = async (page: Page, message?: string) => {
  const dialog = getDialog(page, LOGIN_TITLE);
  await expect(dialog).toBeVisible();
  if (message !== undefined) await expect(dialog).toContainText(message);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
};

/** ロゴは、ログインしていればホームへのリンク、していなければログインの案内を開く */
const expectBrandLeadsHome = async (
  page: Page,
  viewport: { width: number; height: number },
  locateArea: () => Locator,
) => {
  await test.step('ログインしていると、ロゴはホームへのリンクになる', async () => {
    await openShell(page, 'signed-in', viewport);
    const brand = getBrand(locateArea());
    await expect(brand).toHaveAttribute('href', '/home');
    await brand.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await test.step('ログインしていないと、ロゴからログインの案内が開く', async () => {
    await openShell(page, 'guest', viewport);
    await getBrand(locateArea()).click();
    await expectLoginPrompt(page, HOME_LOGIN_MESSAGE);
  });
};

/** 利用者を確認できないとき、ログインの代わりに出る「再試行」でページを読み直す */
const expectRetryReloads = async (
  page: Page,
  viewport: { width: number; height: number },
) => {
  await openShell(page, 'viewer-unavailable', viewport);
  const header = page.getByRole('banner');
  await expect(header.getByText('利用者を確認できませんでした')).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'ログイン', exact: true }),
  ).toHaveCount(0);

  const reloaded = page.waitForEvent('load');
  await header.getByRole('button', { name: '再試行', exact: true }).click();
  await reloaded;
  await expect(header.getByRole('button', { name: '再試行' })).toBeVisible({
    timeout: 30_000,
  });
};

test(
  'PCのメニューのロゴから、ホームかログインの案内へ進む',
  {
    tag: [
      '@case:storybook-shell-side-menu-brand',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await expectBrandLeadsHome(page, desktop, () =>
      page.getByRole('complementary', { name: 'メインナビゲーション' }),
    );
  },
);

test(
  'PCのヘッダーから、見ている区分の作成画面へ進み、未ログインならログインの案内を開く',
  {
    tag: [
      '@case:storybook-shell-desktop-header',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const header = page.getByRole('banner');

    for (const [story, name, href] of [
      ['signed-in', 'セッションを作成', '/sessions/new'],
      ['scenarios-section', 'シナリオを登録', '/scenarios/new'],
    ] as const) {
      await test.step(name, async () => {
        await openShell(page, story, desktop);
        await expect(
          header.getByRole('link', { name, exact: true }),
        ).toHaveAttribute('href', href);
        await expect(header.getByRole('link')).toHaveCount(1);
      });
    }

    await test.step('ログイン', async () => {
      await openShell(page, 'guest', desktop);
      await header
        .getByRole('button', { name: 'ログイン', exact: true })
        .click();
      await expectLoginPrompt(page);
    });
  },
);

test(
  'スマホのヘッダーから、ホーム・通知・マイページへ進み、未ログインならログインの案内を開く',
  {
    tag: [
      '@case:storybook-shell-mobile-header',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const header = page.getByRole('banner');
    await expectBrandLeadsHome(page, mobile, () => header);

    await test.step('ログイン', async () => {
      await header
        .getByRole('button', { name: 'ログイン', exact: true })
        .click();
      await expectLoginPrompt(page);
    });

    await test.step('通知とマイページ', async () => {
      await openShell(page, 'signed-in', mobile);
      await expect(header.getByRole('link', { name: /^通知/ })).toHaveAttribute(
        'href',
        '/notifications',
      );
      await expect(
        header.getByRole('link', { name: 'マイページ', exact: true }),
      ).toHaveAttribute('href', '/users/@gm_taro');
    });
  },
);

test(
  'タブレットのヘッダーから、見ている区分の作成画面へ進む',
  {
    tag: [
      '@case:storybook-shell-tablet-header',
      '@variant:tablet',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const header = page.getByRole('banner');
    const creations = [
      ['signed-in', 'セッションを作成', '/sessions/new'],
      ['scenarios-section', 'シナリオを登録', '/scenarios/new'],
    ] as const;
    for (const [story, name, href] of creations) {
      await openShell(page, story, tablet);
      await expect(
        header.getByRole('link', { name, exact: true }),
      ).toHaveAttribute('href', href);
      for (const [, other] of creations) {
        if (other === name) continue;
        await expect(header.getByRole('link', { name: other })).toHaveCount(0);
      }
    }
  },
);

test(
  'PCで利用者を確認できないとき、ヘッダーの再試行でページを読み直す',
  {
    tag: [
      '@case:storybook-shell-viewer-retry-desktop',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await expectRetryReloads(page, desktop);
  },
);

test(
  'スマホで利用者を確認できないとき、ヘッダーの再試行でページを読み直す',
  {
    tag: [
      '@case:storybook-shell-viewer-retry-mobile',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await expectRetryReloads(page, mobile);
  },
);

/** メニューの丸いボタンと、メニューの外を押す操作で閉じる */
const expectQuickActionsClose = async (page: Page) => {
  await test.step('丸いボタンで開くと最初の項目に、閉じると丸いボタンにフォーカスが移る', async () => {
    await getMenuButton(page).click();
    await expect(
      getQuickActions(page).getByRole('button').first(),
    ).toBeFocused();
    await page
      .getByRole('button', { name: 'メニューを閉じる', exact: true })
      .click();
    await expect(getQuickActions(page)).toBeHidden();
    await expect(getMenuButton(page)).toBeFocused();
  });

  await test.step('メニューの外を押すと閉じる', async () => {
    await getMenuButton(page).click();
    await expect(
      getQuickActions(page).getByRole('button').first(),
    ).toBeFocused();
    await page.mouse.click(120, 300);
    await expect(getQuickActions(page)).toBeHidden();
    await expect(getMenuButton(page)).toBeFocused();
  });
};

const expectDestinations = async (
  page: Page,
  destinations: readonly (readonly [string, string])[],
) => {
  for (const [name, href] of destinations) {
    await test.step(`「${name}」で ${href} へ移る`, async () => {
      await chooseQuickAction(page, name);
      await expect(page.getByTestId('move-tracker')).toHaveAttribute(
        'data-moved-to',
        href,
      );
    });
  }
};

const expectScenarioSearch = async (page: Page) => {
  await test.step('「シナリオ検索」で検索が開き、Escで閉じると丸いボタンに戻る', async () => {
    await chooseQuickAction(page, 'シナリオ検索');
    const search = getDialog(page, 'シナリオを検索');
    await expect(
      search.getByRole('combobox', { name: 'シナリオ名', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(search).toBeHidden();
    await expect(getMenuButton(page)).toBeFocused();
  });
};

const expectShare = async (page: Page) => {
  await test.step('「シェア」で今のページのURLをコピーする', async () => {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await chooseQuickAction(page, 'シェア');
    await expect(getMessage(page, 'リンクをコピーしました')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      page.url(),
    );
  });
};

const COMMON_DESTINATIONS = [
  ['募集を探す', '/recruitments'],
  ['サービスについて', '/about'],
] as const;

for (const { device, viewport } of [
  { device: 'desktop', viewport: desktop },
  { device: 'mobile', viewport: mobile },
] as const) {
  test.describe(device, () => {
    test.beforeEach(async ({ context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    });

    test(
      `ログインしている人が、クイック操作から登録・募集・検索・共有・一覧へ進む（${viewport.width}px）`,
      {
        tag: [
          `@case:storybook-shell-quick-actions-${device}`,
          `@variant:${device}`,
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await openShell(page, 'signed-in', viewport);
        await expectQuickActionsClose(page);
        await expectDestinations(page, [
          ['シナリオ登録', '/scenarios/new'],
          ['セッション募集', '/sessions/new'],
          ['みんなのフィードバックを見る', '/feedback'],
          ...COMMON_DESTINATIONS,
        ]);
        await expectScenarioSearch(page);
        await expectShare(page);
      },
    );

    test(
      `ログインしていない人が、クイック操作から検索・共有・ログインへ進む（${viewport.width}px）`,
      {
        tag: [
          `@case:storybook-shell-guest-quick-actions-${device}`,
          `@variant:${device}`,
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await openShell(page, 'guest', viewport);
        await expectDestinations(page, COMMON_DESTINATIONS);
        await expectScenarioSearch(page);
        await expectShare(page);
        await test.step('「ログイン」でログインの案内が開く', async () => {
          await chooseQuickAction(page, 'ログイン');
          await expectLoginPrompt(page);
          await expect(getMenuButton(page)).toBeFocused();
        });
      },
    );
  });
}

test(
  '初回登録の画面は、Escでも画面の外を押しても閉じない',
  {
    tag: [
      '@case:storybook-shell-signup-required',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openShell(page, 'signup-required', desktop);
    const dialog = getDialog(page, 'プロフィール設定');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('yuzu_trpg').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    // 閉じる動きが始まっていれば data-state が closed になる
    await expect(dialog).toHaveAttribute('data-state', 'open');
    await expect(
      dialog.getByRole('button', { name: '閉じる', exact: true }),
    ).toHaveCount(0);
  },
);

test(
  'Discordの通知の確認は、答えるか、回答済みと分かって閉じるまで残る',
  {
    tag: [
      '@case:storybook-shell-discord-dm-prompt',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const dialog = getDialog(page, 'Discordの通知');

    for (const answer of ['受け取る', '受け取らない'] as const) {
      await test.step(`Escでは閉じず、「${answer}」で閉じる`, async () => {
        await openShell(page, 'discord-dm-question', desktop);
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveAttribute('data-state', 'open');
        await dialog.getByRole('button', { name: answer, exact: true }).click();
        await expect(dialog).toBeHidden();
      });
    }

    for (const close of ['ボタン', 'Esc'] as const) {
      await test.step(`回答済みなら理由を出し、${close}で閉じる`, async () => {
        await openShell(page, 'discord-dm-already-answered', desktop);
        await dialog
          .getByRole('button', { name: '受け取る', exact: true })
          .click();
        await expect(dialog.getByRole('alert')).toContainText(
          '別の画面ですでに回答済み',
        );
        const closeButton = dialog.getByRole('button', {
          name: '閉じる',
          exact: true,
        });
        await expect(closeButton).toBeFocused();
        if (close === 'ボタン') await closeButton.click();
        else await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      });
    }
  },
);

test(
  'Discordの通知の回答を保存できないと、理由を知らせて確認を残し、もう一度答えられる',
  {
    tag: [
      '@case:storybook-shell-discord-dm-failures',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const dialog = getDialog(page, 'Discordの通知');
    const alert = dialog.getByRole('alert');

    for (const [answer, other] of [
      ['受け取る', '受け取らない'],
      ['受け取らない', '受け取る'],
    ] as const) {
      const button = dialog.getByRole('button', { name: answer, exact: true });

      await test.step(`「${answer}」の保存の失敗と、利用者を確認できない失敗を知らせる`, async () => {
        await openShell(page, 'discord-dm-failures', desktop);
        await expect(button).toBeVisible();
        await pauseMockActions(page);
        await button.click();
        // 応答を待つ間にどちらを押しても送らない。送っていれば、次の失敗の文が先に出る
        const pending = dialog.getByRole('button', { name: /保存中/ });
        await expect(pending).toHaveAttribute('aria-disabled', 'true');
        await pending.click({ force: true });
        await dialog
          .getByRole('button', { name: other, exact: true })
          .click({ force: true });
        await finishMockActions(page);
        await expect(alert).toHaveText('回答を保存できませんでした');

        await button.click();
        await expect(alert).toHaveText('利用者を確認できませんでした');
        await expect(getDialog(page, LOGIN_TITLE)).toHaveCount(0);
      });

      await test.step(`「${answer}」の応答が届かなければ、待ったあとで確認できなかったことを知らせる`, async () => {
        await button.click();
        await expect(
          dialog.getByRole('button', { name: /保存中/ }),
        ).toBeVisible();
        await expect(alert).toHaveText(
          'サーバーに接続できず、回答を保存できたか確認できませんでした',
          { timeout: 15_000 },
        );
        await button.click();
        await expect(dialog).toBeHidden();
      });

      await test.step(`「${answer}」の間にログインか登録が無くなっていたら、閉じるとページを読み直す`, async () => {
        await openShell(page, 'discord-dm-viewer-changed', desktop);
        await button.click();
        await expect(alert).toHaveText(
          'ログインの状態が変わったため、保存しませんでした',
        );
        const reloaded = page.waitForEvent('load');
        await dialog
          .getByRole('button', { name: '閉じる', exact: true })
          .click();
        await reloaded;
      });
    }
  },
);
