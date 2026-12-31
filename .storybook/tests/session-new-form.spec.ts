import { expect, test } from '@playwright/test';

import { closeLoginPrompt } from './closeLoginPrompt';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const name = 'セッションを作成';
  // Story の play がログインの案内を先に開くと、フォームは読み上げの対象から外れるので、外れていても見つける
  await expect(
    page.getByRole('form', { name, includeHidden: true }),
  ).toBeVisible({ timeout: 30_000 });
  return page.getByRole('form', { name });
};

/** 見えない input の上に見た目の部品が重なるので、キーボードで切り替える。 */
const toggle = async (page: Page, control: Locator) => {
  const before = await control.isChecked();
  await control.focus();
  await page.keyboard.press('Space');
  await expect(control).toBeChecked({ checked: !before });
};

test(
  'セッション作成の入力欄・切り替え・メンバーの招待・目次を操作でき、入力が募集のプレビューに映る',
  {
    tag: [
      '@case:storybook-session-new-inputs',
      '@variant:empty-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const form = await openStory(page, 'pages-sessions-作成--default');
    const preview = page.getByRole('complementary', {
      name: '募集での見え方',
      exact: true,
    });

    await test.step('一覧に戻る・キャンセルはセッション一覧へのリンク', async () => {
      await expect(
        page.getByRole('link', { name: '一覧に戻る', exact: true }),
      ).toHaveAttribute('href', '/sessions');
      await expect(
        form.getByRole('link', { name: 'キャンセル', exact: true }),
      ).toHaveAttribute('href', '/sessions');
    });

    await test.step('セッション名・募集文の入力がプレビューに映る', async () => {
      await form
        .getByRole('textbox', { name: 'セッション名', exact: true })
        .fill('深海卓 第3回');
      await form
        .getByRole('textbox', { name: '募集文', exact: true })
        .fill('初めての方も歓迎します');
      await expect(
        preview.getByRole('heading', { name: '深海卓 第3回', exact: true }),
      ).toBeVisible();
      await expect(preview.getByText('初めての方も歓迎します')).toBeVisible();
      await expect(preview.getByRole('link')).toHaveCount(0);
    });

    await test.step('目次の項目は節へのリンクで、押すと今いる節になる', async () => {
      const toc = page.getByRole('navigation', { name: '目次', exact: true });
      const item = toc.getByRole('link', { name: /シナリオ/ });
      await expect(item).toHaveAttribute('href', '#scenario');
      await expect(item).not.toHaveAttribute('aria-current', 'location');
      await item.click();
      await expect(item).toHaveAttribute('aria-current', 'location');
    });

    await test.step('自分の参加種別を選べる', async () => {
      const group = form.getByRole('radiogroup', { name: 'あなたの参加種別' });
      await group.locator('label').filter({ hasText: 'プレイヤー' }).click();
      await expect(
        group.getByRole('radio', { name: /プレイヤー/ }),
      ).toBeChecked();
    });

    await test.step('メンバーを名前で探し、矢印キー・クリック・Enterで招待できる', async () => {
      const search = form.getByRole('combobox', { name: '参加者を追加' });
      // 虫眼鏡は装飾（aria-hidden）なので名前で押せない。入力欄の外枠の左端
      // （虫眼鏡の位置）を押し、枠の mouse-down が入力欄へフォーカスを移すことを確かめる
      await search.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(search).toBeFocused();
      await search.fill('ama');
      const results = page.getByRole('listbox', {
        name: '追加する参加者の検索結果',
      });
      await expect(results.getByRole('option')).toHaveCount(1, {
        timeout: 15_000,
      });
      await search.press('ArrowDown');
      await expect(results.getByRole('option').first()).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await results.getByRole('option', { name: /雨宮/ }).click();
      await expect(
        form.getByRole('button', { name: '雨宮さんを外す' }),
      ).toBeVisible();

      await search.fill('kuro');
      const kuro = results.getByRole('option', { name: /kuro/ });
      await expect(kuro).toBeVisible({ timeout: 15_000 });
      await kuro.focus();
      await page.keyboard.press('Enter');
      await expect(
        form.getByRole('button', { name: 'kuroさんを外す' }),
      ).toBeVisible();
    });

    await test.step('「日時を指定」を選んで、日時の行を足し引きできる', async () => {
      await form.getByText('日時を指定', { exact: true }).click();
      const from = form.getByLabel('開催開始日時 1', { exact: true });
      const to = form.getByLabel('開催終了日時 1', { exact: true });
      await from.fill('2026-12-20T20:00');
      await to.fill('2026-12-20T23:00');
      await expect(to).toHaveValue('2026-12-20T23:00');
      // 開始日時がフォームに届くと、入力した行の下に空の2行目が自動で足される
      await expect(
        form.getByLabel('開催開始日時 2', { exact: true }),
      ).toBeVisible();
      await form
        .getByRole('button', { name: '日時を追加', exact: true })
        .click();
      const thirdFrom = form.getByLabel('開催開始日時 3', { exact: true });
      await expect(thirdFrom).toBeFocused();
      await form
        .getByRole('button', { name: '日時を削除 3', exact: true })
        .click();
      await expect(thirdFrom).toHaveCount(0);
    });

    await test.step('使用ツール・追加募集人数・初心者歓迎を変えられる', async () => {
      const tools = form.getByRole('textbox', { name: /使用ツール/ });
      await tools.fill('Discord');
      await expect(tools).toHaveValue('Discord');
      const count = form.getByRole('spinbutton', { name: '追加募集人数' });
      await count.fill('3');
      await count.press('Tab');
      await expect(preview.getByText('残り3席')).toBeVisible();
      await expect(preview.getByText('初心者歓迎')).toHaveCount(0);
      await toggle(page, form.getByRole('checkbox', { name: '初心者歓迎' }));
      await expect(preview.getByText('初心者歓迎')).toBeVisible();
    });

    await test.step('Discord のチャンネル構成をキーボードで選べる', async () => {
      const template = form.getByRole('combobox', {
        name: 'Discordのチャンネル構成',
      });
      await expect(template).toContainText('標準');
      await template.focus();
      await page.keyboard.press('Enter');
      // 一覧にフォーカスが移る前のキー操作は、一覧に届かない
      await expect(page.getByRole('listbox')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(
        page.getByRole('option', { name: /^シンプル/ }),
      ).toHaveAttribute('data-highlighted');
      await page.keyboard.press('Enter');
      await expect(template).toContainText('シンプル');
      await expect(template).toBeFocused();
    });
  },
);

test(
  'シナリオを検索ダイアログで探して選び、変更・解除・閉じることができる',
  {
    tag: [
      '@case:storybook-session-new-scenario',
      '@variant:empty-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const form = await openStory(page, 'pages-sessions-作成--default');
    const preview = page.getByRole('complementary', {
      name: '募集での見え方',
      exact: true,
    });
    const search = page.getByRole('dialog', {
      name: 'シナリオを選ぶ',
      exact: true,
    });
    const candidates = search.getByRole('radio');
    const nameInput = search.getByRole('searchbox', {
      name: 'シナリオ名で検索',
    });
    const idInput = search.getByRole('searchbox', {
      name: 'シナリオIDまたは詳細URLで検索',
    });
    // 「入力を消す」は名前の欄とIDの欄で同じ名前なので、対象の欄の id で絞る
    const clearFor = (id: string) =>
      search.locator(`button[aria-label="入力を消す"][aria-controls="${id}"]`);
    const chip = (name: string) =>
      search.getByRole('button', { name, exact: true });

    await form
      .getByRole('button', { name: 'シナリオを検索', exact: true })
      .click();
    await expect(search).toBeVisible();
    await expect(candidates).toHaveCount(3, { timeout: 15_000 });

    await test.step('絞り込みの3つの条件を切り替えられる', async () => {
      for (const name of ['PLが未プレイ', 'GMが回せる', 'メンバーが保有']) {
        await expect(chip(name)).toHaveAttribute('aria-pressed', 'true');
        await chip(name).click();
        await expect(chip(name)).toHaveAttribute('aria-pressed', 'false');
      }
    });

    await test.step('名前で絞り込み、矢印キーで候補を選び、入力を消す', async () => {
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

    await test.step('候補を押して選び、矢印キーで次に移り、選択で決める', async () => {
      await candidates.nth(0).click();
      await expect(candidates.nth(0)).toHaveAttribute('aria-checked', 'true');
      await candidates.nth(0).press('ArrowDown');
      await expect(candidates.nth(1)).toHaveAttribute('aria-checked', 'true');
      await expect(candidates.nth(1)).toBeFocused();
      await search.getByRole('button', { name: '選択', exact: true }).click();
      await expect(search).toBeHidden();
      await expect(form.getByText('雨音の館')).toBeVisible();
      // シナリオを選ぶと、プレビューから一覧に出ない札が消える
      await expect(
        preview.getByText('募集一覧に非表示・シナリオ未設定'),
      ).toHaveCount(0);
      await form.getByText('フォロワーのみ', { exact: true }).click();
      await expect(
        form.getByRole('radio', { name: 'フォロワーのみ', exact: true }),
      ).toBeChecked();
    });

    await test.step('変更で開き直すと検索の条件が初めの状態に戻り、ダブルクリックで選び直せる', async () => {
      await form
        .getByRole('button', { name: 'シナリオを変更', exact: true })
        .click();
      await expect(search).toBeVisible();
      await expect(chip('PLが未プレイ')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(
        search.getByRole('combobox', { name: 'システムで絞り込み' }),
      ).not.toContainText('ソード・ワールド2.5');
      await candidates.filter({ hasText: '剣と灯火の街道' }).dblclick();
      await expect(search).toBeHidden();
      await expect(form.getByText('剣と灯火の街道')).toBeVisible();
    });

    await test.step('Escとキャンセルでは選んだシナリオを変えずに閉じる', async () => {
      await form
        .getByRole('button', { name: 'シナリオを変更', exact: true })
        .click();
      await expect(search).toBeVisible();
      await nameInput.fill('剣');
      await idInput.fill('01HY5K3X0000000000000000AB');
      await page.keyboard.press('Escape');
      await expect(search).toBeHidden();
      await form
        .getByRole('button', { name: 'シナリオを変更', exact: true })
        .click();
      await expect(search).toBeVisible();
      // 閉じきったときに、入れておいた名前とIDが消えている
      await expect(nameInput).toHaveValue('');
      await expect(idInput).toHaveValue('');
      await search
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(search).toBeHidden();
      await expect(form.getByText('剣と灯火の街道')).toBeVisible();
    });

    await test.step('選択を外すと検索のボタンに戻る', async () => {
      await form
        .getByRole('button', { name: 'シナリオの選択を外す', exact: true })
        .click();
      await expect(form.getByText('剣と灯火の街道')).toHaveCount(0);
      await expect(
        form.getByRole('button', { name: 'シナリオを検索', exact: true }),
      ).toBeVisible();
    });
  },
);

test(
  '入力済みのフォームを送信すると作成中になって押せず、ログイン切れの案内を閉じると送信のボタンに戻る',
  {
    tag: [
      '@case:storybook-session-new-submit',
      '@variant:submitting-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 送信中の Story は作成の Action が終わらないので、待ち時間に左右されずに送信中を確かめられる
    const form = await openStory(page, 'pages-sessions-作成--submitting');
    const submit = form.getByRole('button', { name: /作成中/ });
    await expect(submit).toBeVisible();
    await expect(submit).toHaveAttribute('aria-disabled', 'true');

    await openStory(page, 'pages-sessions-作成--login-expired');
    await closeLoginPrompt(page);
    await expect(
      form.getByRole('button', { name: 'セッションを作成', exact: true }),
    ).toBeFocused();
  },
);

test(
  '参加者とシナリオの検索に失敗したら、その場の「再試行」で候補を出せる',
  {
    tag: [
      '@case:storybook-session-new-search-failed',
      '@variant:search-failed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const form = await openStory(page, 'pages-sessions-作成--search-failed');

    await test.step('参加者の検索', async () => {
      const search = form.getByRole('combobox', { name: '参加者を追加' });
      await search.fill('ama');
      const alert = form
        .getByRole('alert')
        .filter({ hasText: '利用者を検索できませんでした' });
      await expect(alert).toBeVisible({ timeout: 15_000 });
      await alert.getByRole('button', { name: '再試行' }).click();
      await expect(page.getByRole('option', { name: /雨宮/ })).toBeVisible({
        timeout: 15_000,
      });
      await expect(alert).toHaveCount(0);
      await expect(search).toBeFocused();
      await search.press('Escape');
    });

    await test.step('シナリオの検索', async () => {
      await form
        .getByRole('button', { name: 'シナリオを検索', exact: true })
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
    });
  },
);
