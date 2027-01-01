import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const detail = page.getByRole('region', {
    name: 'セッション詳細',
    exact: true,
  });
  await expect(detail).toBeVisible({ timeout: 30_000 });
  return detail;
};

test(
  '主催者は開催中のセッションを完了にでき、完了の確認と完了後の案内をそれぞれの方法で閉じられる',
  {
    tag: [
      '@case:storybook-session-detail-complete',
      '@variant:in-progress-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--in-progress');
    const open = () =>
      detail
        .getByRole('button', { name: 'セッションを完了にする', exact: true })
        .click();
    const confirm = page.getByRole('dialog', {
      name: 'セッションを完了にする',
    });
    const result = confirm.getByRole('textbox', { name: '結果' });
    const recap = confirm.getByRole('textbox', { name: '振り返り' });
    const done = page.getByRole('dialog', { name: '完了', exact: true });

    await test.step('横の案内には、完了の操作を出さない', async () => {
      const aside = page.getByRole('complementary', {
        name: 'セッションの案内',
        exact: true,
      });
      await expect(
        aside.getByRole('heading', { name: '目次', exact: true }),
      ).toBeVisible();
      await expect(
        aside.getByRole('button', { name: 'セッションを完了にする' }),
      ).toHaveCount(0);
    });

    await test.step('振り返りを入れてEscで閉じると、開き直したときに書いた内容が消えている', async () => {
      await open();
      await expect(confirm).toBeVisible();
      await recap.fill('次回は導入を短くする');
      await expect(recap).toHaveValue('次回は導入を短くする');
      await page.keyboard.press('Escape');
      await expect(confirm).toBeHidden();
      await open();
      await expect(confirm).toBeVisible();
      await expect(recap).toHaveValue('');
    });

    await test.step('振り返りを入れてキャンセルで閉じると、開き直したときに書いた内容が消えている', async () => {
      await recap.fill('次回は導入を短くする');
      await confirm
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(confirm).toBeHidden();
      await open();
      await expect(confirm).toBeVisible();
      await expect(recap).toHaveValue('');
    });

    await test.step('完了すると案内が出て、「あとで」で閉じると次は完了の確認から始まる', async () => {
      // 結果の欄の Enter では完了せず、振り返りの欄へ移る
      await result.fill('全員生還');
      await expect(result).toHaveValue('全員生還');
      await result.press('Enter');
      await expect(recap).toBeFocused();
      await expect(confirm).toBeVisible();
      await recap.fill('次回は導入を短くする');
      await confirm
        .getByRole('button', { name: '完了する', exact: true })
        .click();
      await expect(done).toBeVisible({ timeout: 15_000 });
      await expect(done.getByText('セッションが完了しました')).toBeVisible();
      await expect(
        done.getByRole('link', { name: 'レビューを書く', exact: true }),
      ).toHaveAttribute(
        'href',
        /^\/sessions\/history\/[0-9A-Z]{26}#session-review$/,
      );
      await done.getByRole('button', { name: 'あとで', exact: true }).click();
      await expect(done).toBeHidden();
      await open();
      await expect(confirm).toBeVisible();
      await expect(done).toBeHidden();
    });

    await test.step('もう一度完了し、案内をEscで閉じる', async () => {
      await confirm
        .getByRole('button', { name: '完了する', exact: true })
        .click();
      await expect(done).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press('Escape');
      await expect(done).toBeHidden();
    });
  },
);

test(
  '主催者は基本情報の編集で入力欄を変え、シナリオを名前・ID・システムで探して選べる',
  {
    tag: [
      '@case:storybook-session-detail-basic-info-inputs',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--default');
    await detail
      .getByRole('button', { name: '基本情報を編集', exact: true })
      .click();

    await test.step('セッション名・募集文・参加上限を書き換える', async () => {
      const name = detail.getByRole('textbox', { name: /セッション名/ });
      await name.fill('深夜の探索');
      await expect(name).toHaveValue('深夜の探索');
      const description = detail.getByRole('textbox', { name: /募集文/ });
      await description.fill('初めての方も歓迎します');
      await expect(description).toHaveValue('初めての方も歓迎します');
      await expect(detail.getByText('11 / 500')).toBeVisible();
      const limit = detail.getByRole('spinbutton', { name: '参加上限の人数' });
      await limit.fill('6');
      await limit.press('Tab');
      await expect(limit).toHaveValue('6');

      // 参加上限をオフにすると人数の欄が消え、オンに戻すと入れた人数で出る
      const limitSwitch = detail.getByRole('switch', { name: '参加上限' });
      const limitLabel = detail
        .locator('[data-scope="switch"][data-part="root"]')
        .filter({ hasText: '参加上限' });
      await limitLabel.click();
      await expect(limitSwitch).not.toBeChecked();
      await expect(limit).toHaveCount(0);
      await limitLabel.click();
      await expect(limitSwitch).toBeChecked();
      await expect(limit).toHaveValue('6');
    });

    await detail
      .getByRole('button', { name: 'シナリオを変更', exact: true })
      .click();
    const search = page.getByRole('dialog', {
      name: 'シナリオを選ぶ',
      exact: true,
    });
    await expect(search).toBeVisible();
    const candidates = search.getByRole('radio');
    await expect(candidates).toHaveCount(3, { timeout: 15_000 });
    const nameInput = search.getByRole('searchbox', {
      name: 'シナリオ名で検索',
    });
    const idInput = search.getByRole('searchbox', {
      name: 'シナリオIDまたは詳細URLで検索',
    });
    // 「入力を消す」は名前の欄とIDの欄で同じ名前なので、対象の欄の id で絞る
    const clearFor = (id: string) =>
      search.locator(`button[aria-label="入力を消す"][aria-controls="${id}"]`);

    await test.step('名前で絞り込み、矢印キーで候補を選び、入力を消す', async () => {
      // 虫眼鏡は装飾（aria-hidden）なので名前で押せない。入力欄の外枠の左端
      // （虫眼鏡の位置）を押し、枠の mouse-down が入力欄へフォーカスを移すことを確かめる
      await nameInput.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(nameInput).toBeFocused();
      await nameInput.fill('雨音');
      await expect(candidates).toHaveCount(1);
      await nameInput.press('ArrowDown');
      await expect(candidates.first()).toHaveAttribute('aria-checked', 'true');
      await clearFor('scenario-search-input').click();
      await expect(nameInput).toHaveValue('');
      await expect(nameInput).toBeFocused();
      // 名前もIDも入れていないときは、新着のシナリオを並べる
      await expect(
        search.getByRole('heading', { name: '新着シナリオ' }),
      ).toBeVisible();
      await expect(candidates).toHaveCount(3);
    });

    await test.step('IDで探すと名前の欄が使えなくなり、入力を消すと戻る', async () => {
      await idInput.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(idInput).toBeFocused();
      await idInput.fill('01HY5K3X0000000000000000AB');
      await expect(nameInput).toBeDisabled();
      await expect(candidates.first()).toBeVisible();
      await idInput.press('ArrowDown');
      await expect(
        search.locator('[role="radio"][aria-checked="true"]'),
      ).toHaveCount(1);
      await clearFor('scenario-id-or-url-input').click();
      await expect(idInput).toHaveValue('');
      await expect(idInput).toBeFocused();
      await expect(nameInput).toBeEnabled();
      await expect(candidates).toHaveCount(3);
    });

    await test.step('システムを選ぶと絞り込みの欄に表示される', async () => {
      const system = search.getByRole('combobox', {
        name: 'システムで絞り込み',
      });
      await system.click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: 'ソード・ワールド2.5' })
        .click();
      await expect(system).toContainText('ソード・ワールド2.5');
      await expect(candidates).toHaveCount(3);
    });

    await test.step('候補を押して選び、矢印キーで次に移り、ダブルクリックで決める', async () => {
      await candidates.nth(0).click();
      await expect(candidates.nth(0)).toHaveAttribute('aria-checked', 'true');
      await candidates.nth(0).press('ArrowDown');
      await expect(candidates.nth(1)).toHaveAttribute('aria-checked', 'true');
      await expect(candidates.nth(1)).toBeFocused();
      await candidates.filter({ hasText: '剣と灯火の街道' }).dblclick();
      await expect(search).toBeHidden();
      await expect(detail.getByText('剣と灯火の街道')).toBeVisible();
    });

    await test.step('開き直すと検索の入力が初めの状態に戻っている', async () => {
      await detail
        .getByRole('button', { name: 'シナリオを変更', exact: true })
        .click();
      await expect(search).toBeVisible();
      await expect(nameInput).toHaveValue('');
      await expect(idInput).toHaveValue('');
      await page.keyboard.press('Escape');
      await expect(search).toBeHidden();
    });
  },
);

test(
  '主催者はリンクの開く先・編集・削除の確認、GMメモ、目次、他の参加者のキャラシを扱える',
  {
    tag: [
      '@case:storybook-session-detail-manager-tools',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--default');
    const linkName = 'セッション用Discordサーバー';

    await test.step('リンクは別タブで登録したURLを開く', async () => {
      const link = detail.getByRole('link', { name: linkName, exact: true });
      await expect(link).toHaveAttribute('href', 'https://discord.gg/example');
      await expect(link).toHaveAttribute('target', '_blank');
    });

    await test.step('リンクの編集で種類・URL・ラベルを書き換えられる', async () => {
      await detail
        .getByRole('button', { name: `${linkName}を編集`, exact: true })
        .click();
      const dialog = page.getByRole('dialog', { name: 'リンクを編集' });
      await expect(dialog).toBeVisible();
      const url = dialog.getByRole('textbox', { name: /URL/ });
      const label = dialog.getByRole('textbox', { name: /ラベル/ });
      await expect(url).toHaveValue('https://discord.gg/example');
      await expect(label).toHaveValue(linkName);
      const type = dialog.getByRole('combobox', { name: 'リンクタイプ' });
      await type.click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: 'ココフォリア' })
        .click();
      await expect(type).toContainText('ココフォリア');
      await url.fill('https://ccfolia.com/rooms/example');
      await expect(url).toHaveValue('https://ccfolia.com/rooms/example');
      await label.fill('ココフォリアの部屋');
      await expect(label).toHaveValue('ココフォリアの部屋');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });

    await test.step('リンクの削除の確認をEsc・キャンセルで閉じられ、開き直すと同じリンクの確認になる', async () => {
      const remove = detail.getByRole('button', {
        name: `${linkName}を削除`,
        exact: true,
      });
      const confirm = page.getByRole('alertdialog', {
        name: `「${linkName}」を削除しますか？`,
      });
      await remove.click();
      await expect(confirm).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(confirm).toBeHidden();
      await remove.click();
      await expect(confirm).toBeVisible();
      await confirm
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(confirm).toBeHidden();
    });

    await test.step('GMメモを編集すると入力と文字数が変わる', async () => {
      await detail
        .getByRole('button', { name: 'GMメモを編集', exact: true })
        .click();
      const memo = detail.getByRole('textbox', { name: 'GMメモ' });
      await memo.fill('導入は短めに');
      await expect(memo).toHaveValue('導入は短めに');
      await expect(detail.getByText('6 / 2000')).toBeVisible();
    });

    await test.step('目次の項目は節へのリンクで、押すと今いる節になる', async () => {
      const toc = page.getByRole('navigation', { name: '目次', exact: true });
      const item = toc.getByRole('link', { name: /会場・ツール/ });
      await expect(item).toHaveAttribute('href', /-tools$/);
      await item.click();
      await expect(item).toHaveAttribute('aria-current', 'location');
    });

    await test.step('他の参加者のキャラシは別タブで開く', async () => {
      const sheet = detail.getByRole('link', {
        name: 'キャラシあり',
        exact: true,
      });
      await expect(sheet).toHaveAttribute(
        'href',
        'https://example.com/sheet/1',
      );
      await expect(sheet).toHaveAttribute('target', '_blank');
    });
  },
);

test(
  '参加者は自分のキャラシのURLを開き、編集してキャンセル・保存できる',
  {
    tag: [
      '@case:storybook-session-detail-character-sheet',
      '@variant:participant-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-sessions-詳細--as-participant');
    const sheet = detail.getByRole('link', {
      name: 'キャラシあり',
      exact: true,
    });
    await expect(sheet).toHaveAttribute('href', 'https://example.com/sheet/1');
    const edit = detail.getByRole('button', {
      name: 'キャラクターシートURLを編集',
      exact: true,
    });
    const url = detail.getByRole('textbox', { name: 'キャラクターシートURL' });

    await edit.click();
    await url.fill('https://example.com/sheet/2');
    await expect(url).toHaveValue('https://example.com/sheet/2');
    await detail
      .getByRole('button', { name: 'キャンセル', exact: true })
      .click();
    await expect(url).toBeHidden();
    await expect(sheet).toHaveAttribute('href', 'https://example.com/sheet/1');

    await edit.click();
    await expect(url).toHaveValue('https://example.com/sheet/1');
    await url.fill('https://example.com/sheet/2');
    await detail.getByRole('button', { name: '保存', exact: true }).click();
    await expect(url).toBeHidden();
    // 保存すると、開き直したときの入力は保存したURLになる
    await edit.click();
    await expect(url).toHaveValue('https://example.com/sheet/2');
  },
);

test(
  'キャラシ未提出の参加者は「登録」からURLの入力を始められる',
  {
    tag: [
      '@case:storybook-session-detail-character-sheet-register',
      '@variant:participant-without-sheet-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(
      page,
      'pages-sessions-詳細--as-participant-without-sheet',
    );
    await expect(detail.getByText('キャラシ未提出').first()).toBeVisible();
    await detail.getByRole('button', { name: '登録', exact: true }).click();
    const url = detail.getByRole('textbox', { name: 'キャラクターシートURL' });
    await expect(url).toBeVisible();
    await expect(url).toHaveValue('');
  },
);

test(
  'スマホの主催者は目次のダイアログから節へ移ると、ダイアログが閉じる',
  {
    tag: [
      '@case:storybook-session-detail-toc-mobile',
      '@variant:manager-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-詳細--mobile', mobile);
    const open = page
      .getByRole('button', { name: '目次', exact: true })
      .filter({ visible: true });
    const toc = page.getByRole('dialog', { name: '目次' });
    await open.click();
    await expect(toc).toBeVisible();
    const item = toc.getByRole('link', { name: /会場・ツール/ });
    await expect(item).toHaveAttribute('href', /-tools$/);
    await item.click();
    await expect(toc).toBeHidden();
    await open.click();
    await expect(toc).toBeVisible();
    await expect(
      toc.getByRole('link', { name: /会場・ツール/ }),
    ).toHaveAttribute('aria-current', 'location');
  },
);

for (const target of [
  {
    title: '募集の締め切りの確認',
    caseId: 'storybook-session-detail-close-recruiting-error',
    variant: 'close-recruiting-failed-1920',
    story: 'pages-sessions-詳細--close-recruiting-failed',
    error: 'セッションの状態を変更できませんでした',
    open: async (page: Page) => {
      await page
        .getByRole('region', { name: 'セッション詳細', exact: true })
        .getByRole('button', { name: '募集を締め切る', exact: true })
        .click();
    },
    dialog: (page: Page) =>
      page.getByRole('alertdialog', { name: '募集を締め切りますか？' }),
    confirm: '締め切る',
  },
  {
    title: '申請の取り消しの確認',
    caseId: 'storybook-session-detail-cancel-application-error',
    variant: 'cancel-application-failed-1920',
    story: 'pages-sessions-詳細--cancel-application-failed',
    error: '参加申請を取り消せませんでした',
    open: async (page: Page) => {
      await page
        .getByRole('region', { name: 'セッション詳細', exact: true })
        .getByRole('button', { name: '申請取り消し', exact: true })
        .click();
    },
    dialog: (page: Page) =>
      page.getByRole('alertdialog', { name: '参加申請を取り消しますか？' }),
    confirm: '申請を取り消す',
  },
  {
    title: 'リンクの削除の確認',
    caseId: 'storybook-session-detail-delete-link-error',
    variant: 'delete-link-failed-1920',
    story: 'pages-sessions-詳細--delete-link-failed',
    error: 'リンクを削除できませんでした',
    open: async (page: Page) => {
      await page
        .getByRole('region', { name: '会場・ツール', exact: true })
        .getByRole('button', { name: /を削除$/ })
        .first()
        .click();
    },
    dialog: (page: Page) =>
      page.getByRole('alertdialog', { name: /を削除しますか？$/ }),
    confirm: '削除する',
  },
] as const) {
  test(
    `${target.title}は失敗のエラーを出し、閉じて開き直すとエラーが消えている`,
    {
      tag: [
        `@case:${target.caseId}`,
        `@variant:${target.variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, target.story);
      const dialog = target.dialog(page);
      await target.open(page);
      await expect(dialog).toBeVisible();
      const confirm = dialog.getByRole('button', {
        name: target.confirm,
        exact: true,
      });
      await confirm.click();
      await expect(dialog.getByRole('alert')).toContainText(target.error, {
        timeout: 15_000,
      });
      // 送信中は閉じられないので、送信が終わってから Esc を押す
      await expect(confirm).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await target.open(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('alert')).toHaveCount(0);
    },
  );
}

test(
  '基本情報の編集でシナリオの検索に失敗したら、ダイアログの「再試行」で候補を出せる',
  {
    tag: [
      '@case:storybook-session-detail-scenario-search-error',
      '@variant:scenario-search-failed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(
      page,
      'pages-sessions-詳細--scenario-search-failed',
    );
    await detail
      .getByRole('button', { name: '基本情報を編集', exact: true })
      .click();
    await detail
      .getByRole('button', { name: 'シナリオを変更', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'シナリオを選ぶ' });
    const alert = dialog
      .getByRole('alert')
      .filter({ hasText: 'シナリオを検索できませんでした' });
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await alert.getByRole('button', { name: '再試行' }).click();
    await expect(dialog.getByRole('radio')).toHaveCount(3, {
      timeout: 15_000,
    });
    await expect(alert).toHaveCount(0);
  },
);
