import { expect, test } from '@playwright/test';

import { pauseMockActions } from './pauseMockActions';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };
const sectionNames = [
  '配色',
  'プッシュ通知',
  'Discord連携',
  'アカウント',
] as const;

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

const boxOf = async (locator: Locator) => {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error('表示位置を取得できませんでした');
  return box;
};

const section = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
const toc = (page: Page) => page.getByRole('navigation', { name: '目次' });

test(
  'PC のアプリ設定は、目次を左、設定の欄を右に並べ、目次から欄へ移れる',
  {
    tag: [
      '@case:storybook-app-settings-layout-desktop',
      '@variant:layout-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-settings-アプリ設定--default');

    const left = await boxOf(toc(page));
    for (const name of sectionNames) {
      const right = await boxOf(section(page, name));
      expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
    }

    const link = toc(page).getByRole('link', {
      name: 'アカウント',
      exact: true,
    });
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect(section(page, 'アカウント')).toBeInViewport();
  },
);

test(
  'スマホのアプリ設定は、目次を出さず、題名の下に設定の欄を1列に並べる',
  {
    tag: [
      '@case:storybook-app-settings-layout-mobile',
      '@variant:layout-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await openStory(page, 'pages-settings-アプリ設定--default-mobile');

    let above = await boxOf(
      page.getByRole('heading', { level: 1, name: 'アプリ設定' }),
    );
    await expect(toc(page)).toBeHidden();
    for (const name of sectionNames) {
      const below = await boxOf(section(page, name));
      expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
      above = below;
    }
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(mobile.width);
  },
);

test(
  '配色の見本を選ぶと、画面の主色が変わり、見本の色は配色ごとに違う',
  {
    tag: [
      '@case:storybook-app-settings-tone',
      '@variant:tone-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-settings-アプリ設定--default');
    const tones = page.getByRole('radiogroup', { name: '配色', exact: true });
    const sampleColors = () =>
      tones
        .locator('[data-panda-theme]')
        .evaluateAll((samples) =>
          samples.map((sample) => getComputedStyle(sample).backgroundColor),
        );
    const pageColor = () =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue(
          '--colors-accent-500',
        ),
      );
    await expect(tones).toBeVisible();
    const samples = await sampleColors();
    expect(new Set(samples).size).toBe(3);
    const before = await pageColor();

    await tones.getByText('クリーム＋紺', { exact: true }).click();

    await expect(
      tones.getByRole('radio', { name: 'クリーム＋紺', exact: true }),
    ).toBeChecked();
    expect(await pageColor()).not.toBe(before);
    // 画面の配色が変わっても、見本はそれぞれの配色の色のまま
    expect(await sampleColors()).toEqual(samples);
  },
);

test(
  'アプリ設定でDM通知を切り替え、ログアウトする',
  {
    tag: [
      '@case:storybook-app-settings-actions',
      '@variant:actions-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-settings-アプリ設定--default');

    await test.step('DM通知を切り替えると保存される', async () => {
      const dm = section(page, 'DM通知');
      await dm.getByText('DM通知', { exact: true }).click();
      await expect(dm.getByRole('switch', { name: 'DM通知' })).toBeChecked();
      await expect(dm.getByRole('status')).toHaveText('保存しました');
    });

    await test.step('ログアウトを押すと処理中の表示になる', async () => {
      const logout = section(page, 'アカウント').getByRole('button', {
        name: /ログアウト/,
      });
      await pauseMockActions(page);
      // 送信中は名前に読み込み中の表示が加わるため、部分一致で探す。
      await logout.click();
      await expect(logout).toHaveAttribute('aria-disabled', 'true');
    });
  },
);

const DM_KINDS = [
  ['セッションの開始 前日', true],
  ['セッションの開始 1時間前', false],
  ['スケジュールの未提出 毎日 20:00', true],
  ['日程の確定待ち 毎日 20:00', true],
] as const;
const PUSH_KINDS = [
  ['参加・招待', true],
  ['スケジュール・キャラシの依頼', true],
  ['日程の確定・中止', true],
  ['シナリオ・GMの変更', true],
  ['プレイ動画の登録', true],
  ['セッションの開始 前日', true],
  ['セッションの開始 1時間前', true],
  ['スケジュールの未提出 毎日 20:00', true],
  ['参加申請・辞退', true],
  ['日程の確定待ち 毎日 20:00', true],
  ['運営の対応・コメント', true],
] as const;

/** 欄にある種類を、名前を押して1つずつ切り替える。 */
const toggleEveryKind = async (
  page: Page,
  storyId: string,
  sectionName: 'DM通知' | 'プッシュ通知',
  kinds: readonly (readonly [name: string, wasOn: boolean])[],
) => {
  await openStory(page, storyId);
  const kindSection = section(page, sectionName);

  for (const [name, wasOn] of kinds) {
    const kind = kindSection.getByRole('switch', { name, exact: true });
    await expect(kind).toBeChecked({ checked: wasOn });
    await kindSection
      .getByRole('listitem')
      .filter({ has: page.getByRole('switch', { name, exact: true }) })
      .getByText(name.split(' ')[0] ?? name)
      .click();
    await expect(kind).toBeChecked({ checked: !wasOn });
    await expect(kindSection.getByRole('status')).toContainText('保存しました');
  }
};

test(
  'DM通知の種類ごとのスイッチは、名前を押すと切り替わって保存される',
  {
    tag: [
      '@case:storybook-app-settings-dm-kinds',
      '@variant:dm-kinds-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await toggleEveryKind(
      page,
      'pages-settings-アプリ設定--dm-on',
      'DM通知',
      DM_KINDS,
    );
  },
);

test(
  'スマホでも、DM通知の種類ごとのスイッチは、名前を押すと切り替わって保存される',
  {
    tag: [
      '@case:storybook-app-settings-dm-kinds',
      '@variant:dm-kinds-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await toggleEveryKind(
      page,
      'pages-settings-アプリ設定--dm-on-mobile',
      'DM通知',
      DM_KINDS,
    );
  },
);

test(
  'プッシュ通知の種類ごとのスイッチは、名前を押すと切り替わって保存される',
  {
    tag: [
      '@case:storybook-app-settings-push-kinds',
      '@variant:push-kinds-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await toggleEveryKind(
      page,
      'pages-settings-アプリ設定--push-on',
      'プッシュ通知',
      PUSH_KINDS,
    );
  },
);

test(
  'スマホでも、プッシュ通知の種類ごとのスイッチは、名前を押すと切り替わって保存される',
  {
    tag: [
      '@case:storybook-app-settings-push-kinds',
      '@variant:push-kinds-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await toggleEveryKind(
      page,
      'pages-settings-アプリ設定--push-on-mobile',
      'プッシュ通知',
      PUSH_KINDS,
    );
  },
);

/** 「連携」を押す。Story の認証は始められないので、失敗の知らせまで確かめる */
const expectLinkFails = async (
  page: Page,
  sectionName: string,
  provider: 'Discord' | 'Google',
) => {
  const link = section(page, sectionName).getByRole('button', {
    name: `${provider}を連携`,
  });
  await link.click();
  // 知らせは押した欄の1か所だけ
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(section(page, sectionName).getByRole('alert')).toHaveText(
    `${provider}を連携できませんでした。`,
  );
  await expect(link).toBeFocused();
};

const checkUnlinked = async (page: Page, storySuffix: '' | '-mobile') => {
  await openStory(
    page,
    `pages-settings-アプリ設定--discord-unlinked${storySuffix}`,
  );
  const dmSwitch = section(page, 'Discord連携').getByRole('switch', {
    name: 'DM通知',
  });
  await expect(dmSwitch).toHaveAttribute('aria-disabled', 'true');
  await expect(dmSwitch).not.toBeChecked();
  await section(page, 'Discord連携')
    .getByRole('heading', { name: 'DM通知' })
    .click();
  await dmSwitch.press('Space');
  await expect(dmSwitch).not.toBeChecked();
  await expectLinkFails(page, 'Discord連携', 'Discord');
  await expectLinkFails(page, 'アカウント', 'Discord');

  await openStory(
    page,
    `pages-settings-アプリ設定--google-unlinked${storySuffix}`,
  );
  await expectLinkFails(page, 'アカウント', 'Google');
};

test(
  '連携していないログイン方法の「連携」と、使えないDM通知のスイッチを示す',
  {
    tag: [
      '@case:storybook-app-settings-unlinked',
      '@variant:unlinked-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await checkUnlinked(page, '');
  },
);

test(
  'スマホでも、連携していないログイン方法の「連携」と、使えないDM通知のスイッチを示す',
  {
    tag: [
      '@case:storybook-app-settings-unlinked',
      '@variant:unlinked-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await checkUnlinked(page, '-mobile');
  },
);
