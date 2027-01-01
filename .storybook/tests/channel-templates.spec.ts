import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };
const templateId = '01KDHCOCTEMPLATE0000000000';
const listPath = '/settings/channel-templates';

const openStory = async (page: Page, name: string, size = desktop) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`pages-settings-チャンネル構成--${name}`)}&viewMode=story`,
  );
  await expect(
    page.getByRole('heading', { name: 'チャンネル構成', level: 1 }),
  ).toHaveCount(1, { timeout: 30_000 });
};

const boxOf = async (locator: Locator) => {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error('表示位置を取得できませんでした');
  return box;
};

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true });
const form = (page: Page) =>
  page.getByRole('form', { name: 'テンプレートを編集' });
const rows = (page: Page) =>
  page
    .getByRole('list', { name: '作るチャンネル（上から順に作る）' })
    .getByRole('listitem');
/** 並びの行を選ぶボタン。名前は、種類・チャンネルの名前・権限の札の順に読まれる */
const channel = (page: Page, name: string) =>
  rows(page).getByRole('button', {
    name: new RegExp(`^(テキスト|ボイス)チャンネル\\s*${name}`),
  });
const settingsOf = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `「${name}」の設定`, exact: true });
const preview = (page: Page) =>
  page.getByRole('list', { name: /人のときに作られるチャンネル$/ });
const templateName = (page: Page) =>
  form(page).getByRole('textbox', { name: /^テンプレートの名前/ });
const status = (page: Page, message: string | RegExp) =>
  page.getByRole('status').filter({ hasText: message });

const channelNames = async (page: Page) =>
  (await rows(page).allInnerTexts()).map((text) => text.split('\n')[0]);

/** 設定の操作を1つずつ行い、並びに反映されることを確かめる。PC の重ねた面とスマホのシートで同じ */
const changeSettings = async (page: Page, settings: () => Locator) => {
  const row = rows(page).nth(0);

  await test.step('名前と種類を変える', async () => {
    await settings().getByRole('textbox', { name: /^名前/ }).fill('作戦会議');
    await settings().getByText('ボイス', { exact: true }).click();
    await expect(
      settings().getByRole('radio', { name: 'ボイス' }),
    ).toBeChecked();
  });

  await test.step('PLの権限を閲覧にし、対象を特定のPCに絞る', async () => {
    await settings()
      .getByRole('radiogroup', { name: 'PLの権限' })
      .getByText('閲覧', { exact: true })
      .click();
    await settings().getByText('特定のPC', { exact: true }).click();
    await button(settings(), 'PC2').click();
    await expect(button(settings(), 'PC2')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  await test.step('観戦者の権限を閲覧にする', async () => {
    const access = settings().getByRole('radiogroup', { name: '観戦者の権限' });
    await access.getByText('閲覧', { exact: true }).click();
    await expect(access.getByRole('radio', { name: '閲覧' })).toBeChecked();
  });

  return row;
};

test(
  'チャンネル構成の一覧から、編集・新しく作る・複製・設定へ移れる',
  {
    tag: [
      '@case:storybook-channel-templates-list',
      '@variant:list-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'default');

    for (const [name, href] of [
      [/^いつもの CoC 卓/, `${listPath}?template=${templateId}`],
      ['新しいテンプレートを作る', `${listPath}?from=blank`],
      ['標準を複製', `${listPath}?from=standard`],
      ['アプリ設定に戻る', '/settings'],
    ] as const) {
      await expect(page.getByRole('link', { name })).toHaveAttribute(
        'href',
        href,
      );
    }
    await expect(
      page.getByRole('link', { name: /^いつもの CoC 卓/ }),
    ).toHaveAttribute('aria-current', 'page');
  },
);

test(
  'PCでは一覧と並び・見本が横に並び、設定を手前に重ねて開き、ドラッグと設定の変更が並びと見本に反映される',
  {
    tag: [
      '@case:storybook-channel-templates-edit',
      '@variant:edit-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'default');
    const settings = settingsOf(page, '一般');

    await test.step('左に一覧、右に並びと見本が並び、押したチャンネルの設定が右側に重なって開く', async () => {
      await expect(settings).toHaveCount(0);
      const list = await boxOf(
        page.getByRole('navigation', { name: '自分のテンプレート' }),
      );
      const order = await boxOf(rows(page).nth(0));
      const sample = await boxOf(preview(page));
      expect(order.x).toBeGreaterThanOrEqual(list.x + list.width);
      expect(sample.x).toBeGreaterThanOrEqual(list.x + list.width);
      expect(sample.y).toBeGreaterThan(order.y + order.height);

      await channel(page, '一般').click();
      const side = await boxOf(settings);
      // 重ねるだけなので、並びの幅は変わらず、行の名前は隠れない
      expect(await boxOf(rows(page).nth(0))).toEqual(order);
      expect(side.x).toBeLessThan(order.x + order.width);
      const name = await boxOf(
        channel(page, '一般').getByText('一般', { exact: true }),
      );
      expect(side.x).toBeGreaterThan(name.x + name.width);
    });

    await test.step('設定は保存の段より手前に重なり、下の操作はどこにも隠れない', async () => {
      const side = await boxOf(settings);
      const save = await boxOf(button(page, '保存する'));
      expect(side.y + side.height).toBeGreaterThan(save.y + save.height);
      await page.setViewportSize({ width: 1280, height: 720 });
      await button(settings, '下へ').click();
      await expect(rows(page).nth(1)).toContainText('一般');
      await button(settings, '上へ').click();
      await expect(rows(page).nth(0)).toContainText('一般');
      await page.setViewportSize(desktop);
    });

    await test.step('権限の名前が1行に収まる', async () => {
      const access = settings.getByRole('radiogroup', {
        name: '観戦者の権限',
      });
      for (const label of ['編集', '閲覧', '非表示']) {
        const text = access.getByText(label, { exact: true });
        await expect(text).toBeVisible();
        expect(
          await text.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return range.getClientRects().length;
          }),
        ).toBe(1);
      }
    });

    await test.step('つまみをドラッグして離すと、離した位置に並びが変わる', async () => {
      const handle = await boxOf(
        rows(page).nth(0).locator('[aria-hidden="true"]').first(),
      );
      const target = await boxOf(rows(page).nth(2));
      const x = handle.x + handle.width / 2;
      await page.mouse.move(x, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, target.y + target.height / 2, { steps: 12 });
      await page.mouse.move(x, target.y + target.height - 4, { steps: 4 });
      await page.mouse.up();
      await expect
        .poll(async () => (await channelNames(page)).slice(0, 3))
        .toEqual(['共通情報', 'PC1, PC2 …', '一般']);
      await expect(
        status(page, '「一般」を8個中3番目に動かしました'),
      ).toHaveCount(1);
      await expect(settings).toBeVisible();
    });

    await test.step('「上へ」「下へ」で並びが1つずつ動く', async () => {
      await button(settings, '上へ').click();
      await button(settings, '上へ').click();
      await expect(rows(page).nth(0)).toContainText('一般');
      await button(settings, '下へ').click();
      await expect(rows(page).nth(1)).toContainText('一般');
      await button(settings, '上へ').click();
      await expect(rows(page).nth(0)).toContainText('一般');
    });

    await test.step('設定の変更が、並びと見本に反映される', async () => {
      const side = page.getByRole('dialog', { name: /」の設定$/ });
      const row = await changeSettings(page, () => side);
      await expect(row).toContainText('作戦会議');
      await expect(row).toContainText('PC2 閲覧');
      await expect(row).toContainText('観戦者 閲覧');
      await expect(preview(page).getByRole('listitem').first()).toContainText(
        'PC2 閲覧',
      );
      await side.getByText('PLの数だけ作る', { exact: true }).click();
      await expect(row).toContainText('作戦会議1, 作戦会議2 …');
      await expect(preview(page).getByRole('listitem').first()).toHaveText(
        /作戦会議1/,
      );
    });

    await test.step('見本の人数を打ち込むと、その人数の見本に変わる', async () => {
      await page.keyboard.press('Escape');
      await expect(settings).toHaveCount(0);
      const count = page.getByRole('spinbutton', { name: 'PLの人数' });
      await expect(count).toHaveValue('2');
      await count.fill('3');
      await expect(preview(page)).toHaveAccessibleName(
        'PLが3人のときに作られるチャンネル',
      );
      await expect(preview(page).getByText('作戦会議3')).toBeVisible();
    });

    await test.step('チャンネルを足して消し、別のチャンネルを選ぶ', async () => {
      await button(page, 'テキストチャンネルを足す').click();
      await button(page, 'ボイスチャンネルを足す').click();
      await expect(rows(page)).toHaveCount(10);
      await expect(settingsOf(page, '新しいボイス')).toBeVisible();
      // 設定の下に隠れる削除のボタンには、フォーカスも止まらない
      await expect(rows(page).last().locator('button').last()).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(settingsOf(page, '新しいボイス')).toHaveCount(0);
      await button(page, '新しいボイスを削除').click();
      await expect(rows(page)).toHaveCount(9);
      await channel(page, '共通情報').click();
      await expect(settingsOf(page, '共通情報')).toBeVisible();
    });

    await test.step('「変更を取り消す」で、保存したときの内容に戻る', async () => {
      await templateName(page).fill('夜の卓');
      await button(page, '変更を取り消す').click();
      await expect(templateName(page)).toHaveValue('いつもの CoC 卓');
      await expect(rows(page)).toHaveCount(8);
      await expect(button(page, '変更を取り消す')).toBeDisabled();
    });
  },
);

test(
  'チャンネルを選ぶ・足す・消す・並べ替える・設定を変える・保存する操作を、キーボードだけで行える',
  {
    tag: [
      '@case:storybook-channel-templates-keyboard',
      '@variant:keyboard-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'default');
    /** 目当てのものに着くまで Tab（戻るときは Shift+Tab）で進む。着かなければ落ちる */
    const tabTo = async (target: Locator, key = 'Tab') => {
      for (let step = 0; step < 80; step += 1) {
        if (
          await target.evaluate((element) => element === document.activeElement)
        )
          return;
        await page.keyboard.press(key);
      }
      await expect(target).toBeFocused();
    };

    await templateName(page).focus();

    await test.step('チャンネルを選ぶ・閉じる・消す・足す', async () => {
      await tabTo(channel(page, '共通情報'));
      await page.keyboard.press('Enter');
      await expect(
        button(settingsOf(page, '共通情報'), '閉じる'),
      ).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(settingsOf(page, '共通情報')).toHaveCount(0);
      await expect(channel(page, '共通情報')).toBeFocused();
      await tabTo(button(page, '共通情報を削除'));
      await page.keyboard.press('Enter');
      await expect(rows(page)).toHaveCount(7);
      await tabTo(button(page, 'テキストチャンネルを足す'));
      await page.keyboard.press('Enter');
      await expect(rows(page)).toHaveCount(8);
    });

    const settings = page.getByRole('dialog', { name: /」の設定$/ });
    await test.step('設定を変えて、並べ替える', async () => {
      await tabTo(settings.getByRole('textbox', { name: /^名前/ }));
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.type('手がかり');
      await expect(rows(page).last()).toContainText('手がかり');
      await tabTo(settings.getByRole('radio', { name: 'テキスト' }));
      await page.keyboard.press('ArrowRight');
      await expect(
        settings.getByRole('radio', { name: 'ボイス' }),
      ).toBeChecked();
      await tabTo(settings.getByRole('switch', { name: /PLの数だけ作る/ }));
      await page.keyboard.press('Space');
      await expect(rows(page).last()).toContainText('手がかり1, 手がかり2 …');
      await tabTo(button(settings, '上へ'));
      await page.keyboard.press('Enter');
      await expect(rows(page).nth(6)).toContainText('手がかり1, 手がかり2 …');
      await expect(button(settings, '上へ')).toBeFocused();
    });

    await test.step('作るチャンネルが多すぎるときは、減らすと保存できる', async () => {
      await expect(status(page, /多すぎます/)).toBeVisible();
      await tabTo(
        settings.getByRole('switch', { name: /PLの数だけ作る/ }),
        'Shift+Tab',
      );
      await page.keyboard.press('Space');
    });

    await test.step('保存する', async () => {
      await expect(status(page, '未保存')).toBeVisible();
      await tabTo(button(page, '保存する'));
      await page.keyboard.press('Enter');
      await expect(
        status(page, '保存しました。次に作るチャンネルから使われます'),
      ).toBeVisible();
      await expect(rows(page).nth(6)).toContainText('手がかり');
    });
  },
);

test(
  'スマホでは一覧と編集を別々の画面にし、チャンネルの設定をシートで開き、保存の段を画面の下に固定する',
  {
    tag: [
      '@case:storybook-channel-templates-sheet',
      '@variant:sheet-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'not-selected-mobile', mobile);
    await expect(
      page.getByRole('navigation', { name: '自分のテンプレート' }),
    ).toBeVisible();
    await expect(form(page)).toHaveCount(0);

    await openStory(page, 'default-mobile', mobile);
    await expect(
      page.getByRole('navigation', { name: '自分のテンプレート' }),
    ).toBeHidden();
    await expect(
      page.getByRole('link', { name: 'チャンネル構成', exact: true }),
    ).toHaveAttribute('href', listPath);

    const sheet = page.getByRole('dialog', { name: /」の設定$/ });
    await test.step('チャンネルを押すと設定のシートが開き、変更が並びに反映される', async () => {
      await channel(page, '一般').click();
      await expect(sheet).toBeVisible();
      await changeSettings(page, () => sheet);
      const perPlayer = sheet.getByRole('switch', { name: /PLの数だけ作る/ });
      await sheet.getByText('PLの数だけ作る', { exact: true }).click();
      await expect(perPlayer).toBeChecked();
      await sheet.getByText('PLの数だけ作る', { exact: true }).click();
      await expect(perPlayer).not.toBeChecked();
      await button(sheet, '下へ').click();
      await button(sheet, '下へ').click();
      await button(sheet, '上へ').click();
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect(rows(page).nth(1)).toContainText('作戦会議');
    });

    await test.step('並びの下まで動かしても、状態と保存の段が画面の下に残る', async () => {
      await preview(page).getByRole('listitem').last().scrollIntoViewIfNeeded();
      const save = await boxOf(button(page, '保存する'));
      const undo = await boxOf(button(page, '変更を取り消す'));
      const state = await boxOf(status(page, '未保存'));
      for (const box of [save, undo, state]) {
        expect(box.y).toBeGreaterThan(mobile.height / 2);
        expect(box.y + box.height).toBeLessThanOrEqual(mobile.height);
        expect(box.x + box.width).toBeLessThanOrEqual(mobile.width);
      }
    });
  },
);

test(
  'テンプレートの削除は確認してから行い、消すと一覧に戻る',
  {
    tag: [
      '@case:storybook-channel-templates-delete',
      '@variant:delete-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'moving');
    const remove = button(page, 'このテンプレートを削除');
    const dialog = page.getByRole('alertdialog', {
      name: '「いつもの CoC 卓」を削除しますか？',
      exact: true,
    });

    for (const close of [
      () => page.keyboard.press('Escape'),
      () => button(dialog, 'キャンセル').click(),
    ]) {
      await remove.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toHaveCount(0);
      await expect(remove).toBeFocused();
    }

    await remove.click();
    await button(dialog, '削除する').click();
    await expect(page.getByTestId('move-tracker')).toHaveAttribute(
      'data-moved-to',
      listPath,
    );
  },
);

test(
  '共有をオンにすると出るリンクと ID をコピーでき、オフにして確認で確定すると消える',
  {
    tag: [
      '@case:storybook-channel-templates-share',
      '@variant:share-1920',
      '@binding:main',
    ],
  },
  async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openStory(page, 'default');
    const open = button(page, '共有');
    const dialog = page.getByRole('dialog', {
      name: 'テンプレートを共有',
      exact: true,
    });
    const field = (name: string) =>
      dialog.getByRole('textbox', { name, exact: true });
    const toggle = dialog.getByText('リンクか ID を知っている人に共有', {
      exact: true,
    });

    await open.click();
    await expect(field('リンク')).toHaveCount(0);
    await toggle.click();
    await expect(field('リンク')).toHaveValue(
      /\/settings\/channel-templates\?share=K7M2-QX9R-4TBN$/,
    );
    await expect(field('ID')).toHaveValue('K7M2-QX9R-4TBN');

    for (const name of ['リンク', 'ID']) {
      // 欄の端の余白を押しても、欄にフォーカスが移る
      const { x, y, height } = await boxOf(field(name));
      await page.mouse.click(x - 6, y + height / 2);
      await expect(field(name)).toBeFocused();
    }
    const copyLink = button(dialog, 'リンクをコピー');
    const copyId = button(dialog, 'IDをコピー');
    const copied = (name: string) =>
      dialog.getByText(`${name}をコピーしました`, { exact: true });
    const readCopied = () =>
      page.evaluate(() => navigator.clipboard.readText());
    await copyLink.click();
    await expect(copied('リンク')).toHaveCount(1);
    expect(await readCopied()).toBe(await field('リンク').inputValue());
    await copyId.click();
    await expect(copied('ID')).toHaveCount(1);
    await expect(copied('リンク')).toHaveCount(0);
    expect(await readCopied()).toBe('K7M2-QX9R-4TBN');

    const confirm = page.getByRole('alertdialog', {
      name: '渡したリンクと ID を無効にしますか？',
      exact: true,
    });
    const switchInput = dialog.getByRole('switch');
    for (const close of [
      () => page.keyboard.press('Escape'),
      () => button(confirm, 'キャンセル').click(),
    ]) {
      await toggle.click();
      await expect(confirm).toBeVisible();
      await close();
      await expect(confirm).toHaveCount(0);
      await expect(switchInput).toBeChecked();
      await expect(switchInput).toBeFocused();
    }
    await toggle.click();
    await button(confirm, '無効にする').click();
    await expect(confirm).toHaveCount(0);
    await expect(field('リンク')).toHaveCount(0);
    // 保存が終わるまでは閉じられない
    await expect(button(dialog, '閉じる')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  },
);

test(
  'ID を入れて内容を見て追加すると、追加したテンプレートの編集へ移る',
  {
    tag: [
      '@case:storybook-channel-templates-import',
      '@variant:import-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'moving');
    const open = button(page, 'リンク・ID から取り込む');
    const dialog = page.getByRole('dialog', {
      name: 'テンプレートを取り込む',
      exact: true,
    });
    const field = dialog.getByRole('textbox', {
      name: 'リンクか ID',
      exact: true,
    });
    const error = dialog.getByRole('alert');

    for (const close of [
      () => page.keyboard.press('Escape'),
      () => button(dialog, 'キャンセル').click(),
    ]) {
      await open.click();
      await expect(field).toHaveValue('');
      await field.fill('ID ではない文字');
      await close();
      await expect(dialog).toHaveCount(0);
      await expect(open).toBeFocused();
    }

    await open.click();
    await field.fill('ID ではない文字');
    await button(dialog, '内容を見る').click();
    await expect(error).toBeVisible();
    await field.fill('k7m2qx9r4tbn');
    await expect(field).toHaveValue('k7m2qx9r4tbn');
    await expect(error).toHaveCount(0);

    await button(dialog, '内容を見る').click();
    await expect(
      dialog.getByRole('heading', { name: 'いつもの CoC 卓', exact: true }),
    ).toBeFocused();
    await expect(dialog.getByText('ミナのテンプレート')).toBeVisible();
    await expect(
      dialog.getByRole('list', { name: 'チャンネル' }).getByRole('listitem'),
    ).toHaveCount(8);

    await button(dialog, '自分のテンプレートに追加').click();
    await expect(page.getByTestId('move-tracker')).toHaveAttribute(
      'data-moved-to',
      /^\/settings\/channel-templates\?template=[0-9A-Z]{26}$/,
    );
    await expect(dialog).toHaveCount(0);
  },
);

test(
  '変更を残したまま別のテンプレートへ移ろうとすると確認が出て、取りやめると変更が残る',
  {
    tag: [
      '@case:storybook-channel-templates-leave',
      '@variant:leave-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'moving');
    const tracker = page.getByTestId('move-tracker');
    const other = page.getByRole('link', { name: /^マダミス 6人用/ });
    const dialog = page.getByRole('alertdialog', {
      name: '保存していない変更があります',
      exact: true,
    });
    await templateName(page).fill('夜の卓');

    for (const close of [
      () => page.keyboard.press('Escape'),
      () => button(dialog, 'キャンセル').click(),
    ]) {
      await other.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toHaveCount(0);
      await expect(templateName(page)).toHaveValue('夜の卓');
      await expect(tracker).toHaveAttribute('data-moved-to', '');
    }

    await other.click();
    await button(dialog, '変更を捨てて移動').click();
    await expect(tracker).toHaveAttribute(
      'data-moved-to',
      `${listPath}?template=01KDHMADAMYSTEMPLATE000000`,
    );
  },
);

test(
  '別の画面で先に変えられていたら保存せず、最新の内容を読み込める',
  {
    tag: [
      '@case:storybook-channel-templates-conflict',
      '@variant:conflict-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'conflict');
    await templateName(page).fill('夜の卓');
    await button(page, '保存する').click();
    await expect(
      status(page, /^別の画面で変更されたため、保存できません/),
    ).toBeVisible();
    await expect(templateName(page)).toHaveValue('夜の卓');

    await button(page, '最新の内容を読み込む').click();
    await expect(templateName(page)).toHaveValue('別の画面で直した卓');
    await expect(button(page, '最新の内容を読み込む')).toHaveCount(0);
    await expect(button(page, '変更を取り消す')).toBeDisabled();
  },
);

test(
  'テンプレートが見つからないとき、スマホでは一覧に戻るリンクが出る',
  {
    tag: [
      '@case:storybook-channel-templates-not-found',
      '@variant:not-found-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'not-found-mobile', mobile);
    await expect(
      page.getByText('テンプレートが見つかりません', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'チャンネル構成に戻る', exact: true }),
    ).toHaveAttribute('href', listPath);
  },
);

test(
  'アプリ設定から、チャンネル構成の編集へ移れる',
  {
    tag: [
      '@case:storybook-channel-templates-entry',
      '@variant:entry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto(
      `/iframe.html?id=${encodeURIComponent('pages-settings-アプリ設定--default')}&viewMode=story`,
    );
    await expect(
      page
        .getByRole('region', { name: 'チャンネル構成', exact: true })
        .getByRole('link', { name: 'テンプレートを編集', exact: true }),
    ).toHaveAttribute('href', listPath, { timeout: 30_000 });
  },
);
