import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const twoPane = { width: 1360, height: 900 };
const mobile = { width: 390, height: 844 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

/** 一覧の件数（読み上げ用の「検索結果：N件」） */
const expectTotal = async (page: Page, count: number) => {
  await expect(
    page.getByText(`検索結果：${count}件`, { exact: true }),
  ).toHaveCount(1);
};

/** 絞り込みの選択肢（名前のあとに状態が付く） */
const option = (scope: Locator, name: string) =>
  scope.getByRole('checkbox', { name: new RegExp(`^${name}（`) });

/** ラジオの本物の input は隠れているので、項目の label を押す */
const pressRadio = (radio: Locator) =>
  radio.locator('xpath=ancestor::label[1]').click();

const authPrompt = (page: Page) =>
  page.getByRole('dialog', { name: 'ログイン / 新規登録' });

/** 画面の下に留まる知らせに、対象が重なっていない（スクロールが落ち着くまで待つ） */
const expectNotBehind = async (target: Locator, notice: Locator) => {
  await expect
    .poll(async () => {
      const [targetBox, noticeBox] = await Promise.all([
        target.boundingBox(),
        notice.boundingBox(),
      ]);
      if (!targetBox || !noticeBox) return null;
      return targetBox.y + targetBox.height <= noticeBox.y;
    })
    .toBe(true);
};

/** 検索欄の補完の候補を開き、候補の一覧を返す */
const openCompletion = async (page: Page, input: Locator) => {
  await input.fill('');
  await input.pressSequentially('is:');
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  return listbox;
};

/**
 * 検索欄の操作（外枠・補完の候補・キー・フォーカス・IME の変換）を確かめる。
 * 一覧（PC）と縮めた一覧で同じ部品を使うので、置き場所だけを受け取る。
 */
const exerciseSearch = async (page: Page, scope: Locator) => {
  const input = scope.getByRole('combobox', { name: 'フリーワード検索' });

  await test.step('外枠の左端（虫眼鏡の位置）を押すと入力欄にフォーカスが移る', async () => {
    // 外枠は役割も名前も持たない見た目の枠なので、検索欄の form の最初の子として探す
    const field = input.locator('xpath=ancestor::form[1]/div[1]');
    await field.click({ position: { x: 8, y: 8 } });
    await expect(input).toBeFocused();
  });

  await test.step('下矢印キーで候補を移り、Escで閉じ、カーソルを動かすか入力欄を押すと開き直す', async () => {
    const listbox = await openCompletion(page, input);
    const options = listbox.getByRole('option');
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');
    await input.press('ArrowDown');
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await input.pressSequentially('fa');
    await input.press('Escape');
    await expect(listbox).toBeHidden();
    // 値の途中（is:f|a）へカーソルを戻すと、その位置の候補で開き直す
    await input.press('ArrowLeft');
    await expect(listbox).toBeVisible();
    await input.press('Escape');
    await expect(listbox).toBeHidden();
    await input.click();
    await expect(listbox).toBeVisible();
  });

  await test.step('枠に収まらない検索語を横に送ると、色を付けて重ねた文字も同じだけ動く', async () => {
    await input.fill('霧の港町と灯台守の物語'.repeat(12));
    // 見える文字は、読み上げの対象から外した兄弟の要素に描いている
    const mirror = input.locator('xpath=preceding-sibling::div[1]');
    for (const left of [120, 0]) {
      // キーでの移動は描き直しも起こすので、スクロールだけを起こす
      await input.evaluate((element, value) => {
        element.scrollLeft = value;
      }, left);
      await expect
        .poll(() => input.evaluate((element) => element.scrollLeft))
        .toBe(left);
      await expect
        .poll(() => mirror.evaluate((element) => element.scrollLeft))
        .toBe(left);
    }
  });

  await test.step('候補を押すと、検索欄の語が候補で補われ、続けて書けるよう空白が付く', async () => {
    const listbox = await openCompletion(page, input);
    const first = listbox.getByRole('option').first();
    const label = (await first.getAttribute('aria-label')) ?? '';
    await first.click();
    await expect(input).toHaveValue(`is:${label} `);
  });

  await test.step('支援技術の click（detail が 0）でも、候補で補われる', async () => {
    const listbox = await openCompletion(page, input);
    const second = listbox.getByRole('option').nth(1);
    const label = (await second.getAttribute('aria-label')) ?? '';
    await second.dispatchEvent('click');
    await expect(input).toHaveValue(`is:${label} `);
  });

  await test.step('入力欄の外を押してフォーカスが外れると、候補が閉じる', async () => {
    const listbox = await openCompletion(page, input);
    await scope.getByRole('heading', { name: 'シナリオ', exact: true }).click();
    await expect(input).not.toBeFocused();
    await expect(listbox).toBeHidden();
  });

  await test.step('IME の変換中は Enter で候補を補わず候補も開かず、変換を終えると候補が開く', async () => {
    await input.fill('');
    // 実装は compositionstart / compositionend で立てるフラグを見るので、その2つのイベントで変換を再現する
    await input.dispatchEvent('compositionstart');
    await input.pressSequentially('is:');
    await expect(page.getByRole('listbox')).toBeHidden();
    await input.press('Enter');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(input).toHaveValue('is:');
    await input.dispatchEvent('compositionend');
    await expect(page.getByRole('listbox')).toBeVisible();
    await input.fill('');
  });
};

test(
  'シナリオ一覧で、並び替え・もっと見る・絞り込み・カードのリンクとお気に入りを操作できる',
  {
    tag: [
      '@case:storybook-scenarios-browse-list',
      '@variant:grid-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-一覧--default');
    const cards = page.locator('a[data-scenario-id]');
    const filters = page.getByRole('region', { name: '絞り込み', exact: true });

    await test.step('新着順で3件が出て、「もっと見る」で続きが出る', async () => {
      await expectTotal(page, 6);
      await expect(cards).toHaveCount(3);
      await expect(cards.first()).toHaveText('終末にさよなら');
      await page.getByRole('button', { name: 'もっと見る' }).click();
      await expect(cards).toHaveCount(6);
    });

    await test.step('並び替えで古い順を選ぶと、いちばん古いシナリオが先頭になる', async () => {
      await page.getByRole('combobox', { name: '並び替え' }).click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: '古い順' })
        .click();
      await expect(cards.first()).toHaveText('海辺のあいまいな約束');
    });

    await test.step('カードのシナリオ名は、そのシナリオの詳細へのリンク', async () => {
      await expect(cards.first()).toHaveAttribute(
        'href',
        /^\/scenarios\/scenario-seaside(\?|$)/,
      );
    });

    await test.step('カードのお気に入りを押すと、押された状態になる', async () => {
      const favorite = page.getByRole('button', {
        name: '「海辺のあいまいな約束」をお気に入り',
      });
      await expect(favorite).toHaveAttribute('aria-pressed', 'false');
      await favorite.click();
      await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    });

    await test.step('分類でお気に入りを選ぶと選ばれ、「フィルターをクリア」が出る', async () => {
      const clear = filters.getByRole('button', { name: 'フィルターをクリア' });
      await expect(clear).toHaveCount(0);
      const fav = filters.getByRole('radio', { name: /^お気に入り/ });
      await pressRadio(fav);
      await expect(fav).toBeChecked();
      await expect(clear).toBeVisible();
      await clear.click();
      await expect(
        filters.getByRole('radio', { name: /^すべて/ }),
      ).toBeChecked();
      await expect(clear).toHaveCount(0);
    });

    await test.step('システムとタグの選択肢を押すと含む条件になり、一覧が絞られる', async () => {
      const coc6 = option(filters, 'CoC 6版');
      await coc6.click();
      await expect(coc6).toHaveAttribute('aria-checked', 'true');
      await expectTotal(page, 4);
      const horror = option(filters, 'ホラー');
      await horror.click();
      await expect(horror).toHaveAttribute('aria-checked', 'true');
      await expectTotal(page, 0);
      await filters.getByRole('button', { name: 'フィルターをクリア' }).click();
      await expect(coc6).toHaveAttribute('aria-checked', 'false');
      await expectTotal(page, 6);
    });

    await test.step('「他1件を表示」で、隠れていたシステムとタグが出る', async () => {
      const systems = filters.getByRole('group', { name: 'システム' });
      const tags = filters.getByRole('group', { name: 'タグ' });
      await expect(option(systems, 'ダブルクロス The 3rd')).toHaveCount(0);
      await systems.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(systems, 'ダブルクロス The 3rd')).toBeVisible();
      await expect(option(tags, '和風')).toHaveCount(0);
      await tags.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(tags, '和風')).toBeVisible();
    });
  },
);

test(
  'シナリオ一覧の検索欄で、補完・キー操作・検索・クリア・条件のリセット・書き方を操作できる',
  {
    tag: [
      '@case:storybook-scenarios-browse-search',
      '@variant:grid-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-一覧--default');
    const list = page.getByRole('region', { name: 'シナリオ', exact: true });
    const input = list.getByRole('combobox', { name: 'フリーワード検索' });

    await exerciseSearch(page, list);

    await test.step('語を入れて Enter で検索すると一覧が絞られ、クリアで欄が空になる', async () => {
      await input.fill('雨');
      await expect(input).toHaveValue('雨');
      await input.press('Enter');
      await expectTotal(page, 1);
      await list.getByRole('button', { name: '検索欄をクリア' }).click();
      await expect(input).toHaveValue('');
      await expect(input).toBeFocused();
      await input.press('Enter');
      await expectTotal(page, 6);
    });

    await test.step('合うシナリオが無いときの「条件をリセット」で一覧が戻る', async () => {
      await input.fill('存在しないシナリオ');
      await input.press('Enter');
      await expectTotal(page, 0);
      await list.getByRole('button', { name: '条件をリセット' }).click();
      await expectTotal(page, 6);
      await expect(input).toHaveValue('');
    });

    await test.step('「検索の書き方」をダイアログで開き、Escで閉じる', async () => {
      await list.getByRole('button', { name: '検索の書き方' }).click();
      const help = page.getByRole('dialog', { name: '検索の書き方' });
      await expect(help).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(help).toBeHidden();
    });
  },
);

test(
  'シナリオ一覧の空・取得の失敗・未ログインの状態で、登録・再試行・ログインの案内を操作できる',
  {
    tag: [
      '@case:storybook-scenarios-browse-states',
      '@variant:states-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('空の一覧の「シナリオを登録する」で登録方法のリンクを並べたダイアログが開き、Escで閉じる', async () => {
      await openStory(page, 'pages-scenarios-一覧--empty');
      const open = page.getByRole('button', { name: 'シナリオを登録する' });
      const dialog = page.getByRole('dialog', { name: 'シナリオを登録' });
      await open.click();
      await expect(dialog).toBeVisible();
      const manual = dialog.getByRole('link', { name: '手動で入力' });
      const fromUrl = dialog.getByRole('link', { name: 'URLから読み込む' });
      await expect(manual).toHaveAttribute('href', '/scenarios/new');
      await expect(fromUrl).toHaveAttribute('href', '/scenarios/import');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });

    await test.step('お気に入りの状態だけを確認できない一覧は、カードを残してお気に入りを出さず、「再試行」で状態が出る', async () => {
      for (const story of ['favorite-unknown', 'mobile-favorite-unknown']) {
        await openStory(
          page,
          `pages-scenarios-一覧--${story}`,
          story === 'favorite-unknown' ? desktop : mobile,
        );
        const alert = page.getByRole('alert').filter({
          hasText: 'お気に入りの状態を確認できませんでした',
        });
        const favorites = page.getByRole('button', { name: /をお気に入り$/ });
        await expect(alert).toBeInViewport({ ratio: 1 });
        await expect(page.locator('a[data-scenario-id]')).toHaveCount(3);
        await expect(favorites).toHaveCount(0);
        await alert.getByRole('button', { name: '再試行' }).click();
        await expect(alert).toHaveCount(0);
        await expect(favorites).toHaveCount(3);
      }
    });

    await test.step('取得に失敗した一覧の「再試行」で、一覧が出る', async () => {
      await openStory(page, 'pages-scenarios-一覧--fetch-failed');
      const alert = page.getByRole('alert').filter({
        hasText: 'シナリオの取得に失敗しました',
      });
      await expect(alert).toBeVisible();
      await alert.getByRole('button', { name: '再試行' }).click();
      await expect(alert).toHaveCount(0);
      await expect(page.locator('a[data-scenario-id]')).toHaveCount(3);
    });

    await test.step('条件を変えた取得に失敗すると、残したカードを下まで送らなくても失敗の知らせが見え、Tabで移った先がその裏に隠れない', async () => {
      const alert = page.getByRole('alert').filter({
        hasText: 'シナリオの取得に失敗しました',
      });
      for (const [story, viewport] of [
        ['refetch-failed', { width: 1360, height: 480 }],
        ['mobile-refetch-failed', mobile],
      ] as const) {
        await openStory(page, `pages-scenarios-一覧--${story}`, viewport);
        const cards = page.locator('a[data-scenario-id]');
        await expect(cards).toHaveCount(3);
        await expect(cards.last()).not.toBeInViewport({ ratio: 1 });
        await expect(alert).toBeInViewport({ ratio: 1 });
        // カードの中のボタンも通りながら、最後のカードまで進む
        await cards.first().focus();
        const lastCardId = await cards.last().getAttribute('data-scenario-id');
        const focused = page.locator('*:focus');
        let focusedCardId: string | null = null;
        for (
          let count = 0;
          count < 20 && focusedCardId !== lastCardId;
          count += 1
        ) {
          await page.keyboard.press('Tab');
          await expectNotBehind(focused, alert);
          focusedCardId = await focused.getAttribute('data-scenario-id');
        }
        expect(focusedCardId).toBe(lastCardId);
      }
    });

    await test.step('未ログインで個人の分類を選ぶと、選ばれずにログインを案内する', async () => {
      await openStory(page, 'pages-scenarios-一覧--logged-out');
      const filters = page.getByRole('region', {
        name: '絞り込み',
        exact: true,
      });
      const fav = filters.getByRole('radio', { name: /^お気に入り/ });
      await pressRadio(fav);
      await expect(authPrompt(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(authPrompt(page)).toBeHidden();
      await expect(fav).not.toBeChecked();
    });

    await test.step('未ログインで個人の分類を指定した空の一覧の「ログイン」で、ログインを案内する', async () => {
      await openStory(
        page,
        'pages-scenarios-一覧--logged-out-personal-category',
      );
      await page
        .getByRole('region', { name: 'シナリオ', exact: true })
        .getByRole('button', { name: 'ログイン', exact: true })
        .click();
      await expect(authPrompt(page)).toBeVisible();
    });
  },
);

test(
  'スマホのシナリオ一覧で、絞り込みのシートを開いて条件を選び、クリア・表示・Escで操作できる',
  {
    tag: [
      '@case:storybook-scenarios-browse-sheet',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-一覧--mobile', mobile);
    const open = page.getByRole('button', { name: /^絞り込み/ });
    const sheet = page.getByRole('dialog', { name: '絞り込み' });

    await test.step('「絞り込み」でシートが開き、Escで閉じる', async () => {
      await open.click();
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    });

    await test.step('シートで分類・システム・タグを選ぶと一覧に反映され、「フィルターをクリア」で戻る', async () => {
      await open.click();
      const fav = sheet.getByRole('radio', { name: /^お気に入り/ });
      await pressRadio(fav);
      await expect(fav).toBeChecked();
      const systems = sheet.getByRole('group', { name: 'システム' });
      const tags = sheet.getByRole('group', { name: 'タグ' });
      await systems.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(systems, 'ダブルクロス The 3rd')).toBeVisible();
      await tags.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(tags, '和風')).toBeVisible();
      const coc6 = option(systems, 'CoC 6版');
      await coc6.click();
      await expect(coc6).toHaveAttribute('aria-checked', 'true');
      const horror = option(tags, 'ホラー');
      await horror.click();
      await expect(horror).toHaveAttribute('aria-checked', 'true');
      await expect(
        sheet.getByRole('button', { name: '0件を表示' }),
      ).toBeVisible();
      await sheet.getByRole('button', { name: 'フィルターをクリア' }).click();
      await expect(coc6).toHaveAttribute('aria-checked', 'false');
      await expect(horror).toHaveAttribute('aria-checked', 'false');
      await expect(sheet.getByRole('radio', { name: /^すべて/ })).toBeChecked();
    });

    await test.step('「6件を表示」でシートが閉じる', async () => {
      await sheet.getByRole('button', { name: '6件を表示' }).click();
      await expect(sheet).toBeHidden();
    });
  },
);

test(
  '未ログインのスマホのシナリオ一覧で、シートの個人の分類を選ぶとログインを案内する',
  {
    tag: [
      '@case:storybook-scenarios-browse-sheet-guest',
      '@variant:mobile-guest-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-一覧--mobile-logged-out', mobile);
    await page.getByRole('button', { name: /^絞り込み/ }).click();
    const sheet = page.getByRole('dialog', { name: '絞り込み' });
    const fav = sheet.getByRole('radio', { name: /^お気に入り/ });
    await pressRadio(fav);
    await expect(authPrompt(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(authPrompt(page)).toBeHidden();
    await expect(fav).not.toBeChecked();
  },
);

test(
  '2ペインのシナリオの縮めた一覧で、検索欄・絞り込みのダイアログ・条件のチップ・リセットを操作できる',
  {
    tag: [
      '@case:storybook-scenarios-compact-filters',
      '@variant:two-pane-1360',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--without-aside', twoPane);
    const list = page.getByRole('region', {
      name: 'シナリオ一覧',
      exact: true,
    });
    const rows = list.getByRole('listitem').getByRole('link');
    const trigger = list.getByRole('button', { name: /^絞り込み/ });
    const dialog = page.getByRole('dialog', { name: '絞り込み' });

    await exerciseSearch(page, list);

    await test.step('ダイアログで分類・システム・タグを選び、「リセット」で戻る', async () => {
      await trigger.click();
      await expect(dialog).toBeVisible();
      const fav = dialog.getByRole('radio', { name: /^お気に入り/ });
      await pressRadio(fav);
      await expect(fav).toBeChecked();
      const systems = dialog.getByRole('group', { name: 'システム' });
      const tags = dialog.getByRole('group', { name: 'タグ' });
      await systems.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(systems, 'ダブルクロス The 3rd')).toBeVisible();
      await tags.getByRole('button', { name: '他1件を表示' }).click();
      await expect(option(tags, '和風')).toBeVisible();
      const horror = option(tags, 'ホラー');
      await horror.click();
      await expect(horror).toHaveAttribute('aria-checked', 'true');
      await dialog.getByRole('button', { name: 'リセット' }).click();
      await expect(horror).toHaveAttribute('aria-checked', 'false');
      await expect(
        dialog.getByRole('radio', { name: /^すべて/ }),
      ).toBeChecked();
    });

    await test.step('システムを選んで「この条件で表示」で閉じると一覧が絞られ、条件のチップで外せる', async () => {
      const coc6 = option(dialog, 'CoC 6版');
      await coc6.click();
      await expect(coc6).toHaveAttribute('aria-checked', 'true');
      await dialog.getByRole('button', { name: 'この条件で表示' }).click();
      await expect(dialog).toBeHidden();
      // 詳細の Story は先頭のシナリオを詳細のもの（CoC 6版でない）に替えている
      await expect(rows).toHaveCount(3);
      await list.getByRole('button', { name: '条件「CoC 6版」を外す' }).click();
      await expect(rows).toHaveCount(6);
    });

    await test.step('合うシナリオが無いときの「条件をリセット」で一覧が戻る', async () => {
      const input = list.getByRole('combobox', { name: 'フリーワード検索' });
      await input.fill('存在しないシナリオ');
      await input.press('Enter');
      await expect(rows).toHaveCount(0);
      await list.getByRole('button', { name: '条件をリセット' }).click();
      await expect(rows).toHaveCount(6);
    });
  },
);

test(
  '未ログインの2ペインのシナリオの縮めた一覧で、絞り込みの個人の分類を選ぶとログインを案内する',
  {
    tag: [
      '@case:storybook-scenarios-compact-guest',
      '@variant:two-pane-guest-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--logged-out');
    const list = page.getByRole('region', {
      name: 'シナリオ一覧',
      exact: true,
    });
    await list.getByRole('button', { name: /^絞り込み/ }).click();
    const dialog = page.getByRole('dialog', { name: '絞り込み' });
    const fav = dialog.getByRole('radio', { name: /^お気に入り/ });
    await pressRadio(fav);
    await expect(authPrompt(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(authPrompt(page)).toBeHidden();
    await expect(fav).not.toBeChecked();
  },
);

test(
  '2ペインのシナリオの縮めた一覧の続きあり・取得の失敗・未ログインの状態で、もっと見る・再試行・ログインの案内を操作できる',
  {
    tag: [
      '@case:storybook-scenarios-compact-states',
      '@variant:two-pane-states-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const list = page.getByRole('region', {
      name: 'シナリオ一覧',
      exact: true,
    });
    const rows = list.getByRole('listitem').getByRole('link');

    await test.step('続きのある縮めた一覧の「もっと見る」で、続きの行が出る', async () => {
      await openStory(page, 'pages-scenarios-詳細--compact-list-has-more');
      await expect(rows).toHaveCount(3);
      await list.getByRole('button', { name: 'もっと見る' }).click();
      await expect(rows).toHaveCount(6);
    });

    await test.step('取得に失敗した縮めた一覧の「再試行」で、一覧が出る', async () => {
      await openStory(page, 'pages-scenarios-詳細--compact-list-fetch-failed');
      const alert = list.getByRole('alert').filter({
        hasText: 'シナリオの取得に失敗しました',
      });
      await expect(alert).toBeVisible();
      await alert.getByRole('button', { name: '再試行' }).click();
      await expect(alert).toHaveCount(0);
      await expect(rows).toHaveCount(6);
    });

    await test.step('条件を変えた取得に失敗した縮めた一覧は、行を残し、Tabで移った行が失敗の知らせの裏に隠れない', async () => {
      await openStory(
        page,
        'pages-scenarios-詳細--compact-list-refetch-failed',
        { width: 1360, height: 720 },
      );
      const alert = list.getByRole('alert').filter({
        hasText: 'シナリオの取得に失敗しました',
      });
      await expect(rows).toHaveCount(6);
      await expect(alert).toBeInViewport({ ratio: 1 });
      await rows.first().focus();
      for (let index = 1; index < 6; index += 1) {
        await page.keyboard.press('Tab');
        await expect(rows.nth(index)).toBeFocused();
        await expectNotBehind(rows.nth(index), alert);
      }
    });

    await test.step('未ログインで個人の分類を指定した空の縮めた一覧の「ログイン」で、ログインを案内する', async () => {
      await openStory(
        page,
        'pages-scenarios-詳細--compact-list-guest-personal-category',
      );
      await list.getByRole('button', { name: 'ログイン', exact: true }).click();
      await expect(authPrompt(page)).toBeVisible();
    });
  },
);
