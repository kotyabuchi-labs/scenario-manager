import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
  // storybook dev のときだけ出る Agentation のツールバーが、スマホ幅で
  // シート下端のボタンに重なるので隠す（storybook build には出ない）。
  await page.addStyleTag({
    content: '[data-feedback-toolbar] { display: none !important; }',
  });
};

const keywordOf = (filters: Locator) =>
  filters.getByRole('searchbox', { name: 'キーワード', exact: true });

/** 虫眼鏡のアイコンを押すと、入力欄の外枠が入力欄にフォーカスを移す。 */
const focusKeywordFromIcon = async (filters: Locator) => {
  const keyword = keywordOf(filters);
  await expect(keyword).not.toBeFocused();
  await keyword.locator('xpath=..').locator('svg').first().click();
  await expect(keyword).toBeFocused();
};

/** 送信されても、絞り込みのフォームはページを読み込み直さない。 */
const expectSubmitPrevented = async (filters: Locator) => {
  const isPrevented = await filters.locator('form').evaluate((form) => {
    const event = new SubmitEvent('submit', {
      bubbles: true,
      cancelable: true,
    });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(isPrevented).toBe(true);
};

const clearButtonOf = (filters: Locator) =>
  filters.getByRole('button', { name: '条件をクリア', exact: true });

const systemChipOf = (filters: Locator, name: string) =>
  filters.getByRole('button', { name, exact: true });

test(
  '募集一覧の常設の絞り込み・並び替え・条件の解除・もっと見る・再試行を操作できる',
  {
    tag: [
      '@case:storybook-recruitment-list-panel-operations',
      '@variant:panel-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-一覧--default', desktop);
    const panel = page.getByRole('region', { name: '絞り込み', exact: true });
    const keyword = keywordOf(panel);
    const resultCount = page
      .locator('[aria-live="polite"]')
      .and(page.getByText(/^\d+件$/));
    const cards = page.getByRole('article');
    await expect(resultCount).toHaveText('4件');

    await test.step('アイコンを押すとキーワードの入力欄にフォーカスする', async () => {
      await focusKeywordFromIcon(panel);
    });

    await test.step('入力しただけでは適用せず、Enterで適用してカードのリンクに条件を引き継ぐ', async () => {
      await expect(clearButtonOf(panel)).toHaveCount(0);
      await keyword.fill('霧');
      await expect(clearButtonOf(panel)).toBeVisible();
      await expect(resultCount).toHaveText('4件');
      await keyword.press('Enter');
      await expect(resultCount).toHaveText('1件');
      await expect(
        cards.getByRole('link', { name: '霧の港町', exact: true }),
      ).toHaveAttribute('href', /^\/recruitments\/[0-9A-Z]{26}\?.*q=/);
    });

    await test.step('フォームを送信してもページを読み込み直さない', async () => {
      await expectSubmitPrevented(panel);
      await expect(keyword).toHaveValue('霧');
    });

    await test.step('条件をクリアすると全件に戻る', async () => {
      await clearButtonOf(panel).click();
      await expect(resultCount).toHaveText('4件');
      await expect(keyword).toHaveValue('');
      await expect(clearButtonOf(panel)).toHaveCount(0);
    });

    await test.step('ゲームシステムを選び、結果の上の条件から外せる', async () => {
      const chip = systemChipOf(panel, 'シノビガミ');
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(resultCount).toHaveText('1件');
      await page
        .getByRole('button', { name: 'シノビガミの条件を外す', exact: true })
        .click();
      await expect(resultCount).toHaveText('4件');
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
    });

    await test.step('残り席順に並び替えると、席の多い募集が先頭になる', async () => {
      const firstHeading = cards.first().getByRole('heading', { level: 2 });
      await expect(firstHeading).toHaveText('星降る夜の約束');
      await page
        .getByRole('radiogroup', { name: '並び替え', exact: true })
        .getByRole('radio', { name: '残り席順', exact: true })
        .click();
      await expect(firstHeading).toHaveText('霧の港町');
    });

    await test.step('0件のときは検索条件をクリアで全件に戻る', async () => {
      await keyword.fill('存在しない固有シナリオ');
      await keyword.press('Enter');
      await expect(
        page.getByRole('heading', {
          name: '条件に合う募集はありません',
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: '検索条件をクリア', exact: true })
        .click();
      await expect(resultCount).toHaveText('4件');
      await expect(cards).toHaveCount(4);
    });

    await test.step('続きがあるときは、もっと見るで残りを読み込む', async () => {
      await openStory(page, 'pages-recruitments-一覧--has-more', desktop);
      await expect(cards).toHaveCount(2);
      await page
        .getByRole('button', { name: 'もっと見る', exact: true })
        .click();
      await expect(cards).toHaveCount(4);
      await expect(
        page.getByRole('button', { name: 'もっと見る', exact: true }),
      ).toHaveCount(0);
    });

    await test.step('取得に失敗したときは、再試行で一覧を取り直す', async () => {
      await openStory(page, 'pages-recruitments-一覧--retry-recovers', desktop);
      const alert = page.getByRole('alert').filter({
        hasText: '一覧を取得できませんでした',
      });
      await expect(alert).toBeVisible();
      await expect(cards).toHaveCount(0);
      await alert.getByRole('button', { name: '再試行', exact: true }).click();
      await expect(cards).toHaveCount(4);
      await expect(alert).toBeHidden();
    });
  },
);

test(
  'スマホの募集一覧で絞り込みシートを開き、条件を変えて結果を見る・閉じることができる',
  {
    tag: [
      '@case:storybook-recruitment-list-sheet-operations',
      '@variant:sheet-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-一覧--mobile', mobile);
    // 条件を適用すると「絞り込み 1件適用中」のように件数が名前に加わる。
    const trigger = page
      .getByRole('button', { name: /^絞り込み/ })
      .filter({ visible: true });
    const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });
    const keyword = keywordOf(sheet);
    const showResults = (count: number) =>
      sheet.getByRole('button', { name: `${count}件を表示`, exact: true });

    await test.step('絞り込みのボタンでシートを開く', async () => {
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await trigger.click();
      await expect(sheet).toBeVisible();
    });

    await test.step('キーワードを入力してEnterで適用し、送信では読み込み直さない', async () => {
      await focusKeywordFromIcon(sheet);
      await keyword.fill('霧');
      await expect(clearButtonOf(sheet)).toBeVisible();
      await expect(showResults(4)).toBeVisible();
      await keyword.press('Enter');
      await expect(showResults(1)).toBeVisible();
      await expectSubmitPrevented(sheet);
      await expect(keyword).toHaveValue('霧');
    });

    await test.step('条件をクリアし、ゲームシステムで絞り込む', async () => {
      await clearButtonOf(sheet).click();
      await expect(showResults(4)).toBeVisible();
      await expect(keyword).toHaveValue('');
      const chip = systemChipOf(sheet, 'シノビガミ');
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(showResults(1)).toBeVisible();
    });

    await test.step('件数のボタンでシートを閉じ、結果を見る', async () => {
      await showResults(1).click();
      await expect(sheet).toBeHidden();
      await expect(page.getByRole('article')).toHaveCount(1);
    });

    await test.step('開き直したシートはEscapeで閉じる', async () => {
      await trigger.click();
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
  },
);

test(
  '募集詳細の左の縮めた一覧で絞り込み・行のリンク・もっと見る・再試行を操作できる',
  {
    tag: [
      '@case:storybook-recruitment-compact-list-operations',
      '@variant:compact-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-詳細--default', desktop);
    const list = page.getByRole('navigation', { name: '募集', exact: true });
    const rows = list.getByRole('listitem').getByRole('link');
    const trigger = list.getByRole('button', { name: /^絞り込み/ });
    const dialog = page.getByRole('dialog', { name: '絞り込み', exact: true });
    const keyword = keywordOf(dialog);
    const apply = dialog.getByRole('button', {
      name: 'この条件で表示',
      exact: true,
    });
    await expect(rows).toHaveCount(4);

    await test.step('行は条件を引き継いだ募集詳細へのリンクで、開いている募集を示す', async () => {
      await expect(list.locator('a[aria-current="page"]')).toHaveCount(1);
      await expect(rows.first()).toHaveAttribute(
        'href',
        /^\/recruitments\/[0-9A-Z]{26}$/,
      );
    });

    await test.step('絞り込みのダイアログで入力したキーワードを、Enterで適用して閉じる', async () => {
      await trigger.click();
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: '4件を表示', exact: true }),
      ).toBeVisible();
      await focusKeywordFromIcon(dialog);
      await keyword.fill('霧');
      await expect(apply).toBeVisible();
      await expectSubmitPrevented(dialog);
      await expect(keyword).toHaveValue('霧');
      await expect(rows).toHaveCount(4);
      await keyword.press('Enter');
      await expect(dialog).toBeHidden();
      await expect(rows).toHaveCount(1);
    });

    await test.step('リセットしてゲームシステムを選び、「この条件で表示」で結果を見る', async () => {
      await trigger.click();
      await dialog
        .getByRole('button', { name: 'リセット', exact: true })
        .click();
      await expect(keyword).toHaveValue('');
      const chip = systemChipOf(dialog, 'シノビガミ');
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(rows.first()).toContainText('霧の港町');
      await apply.click();
      await expect(dialog).toBeHidden();
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText('雨上がりのアトリエ');
      await expect(rows.first()).toHaveAttribute(
        'href',
        /^\/recruitments\/[0-9A-Z]{26}\?.*systems=/,
      );
    });

    await test.step('カレンダーで選んだ開催日で絞り込む', async () => {
      await trigger.click();
      await dialog
        .getByRole('button', { name: 'リセット', exact: true })
        .click();
      const dateFrom = dialog.getByRole('textbox', { name: /開催日の開始/ });
      await dateFrom.fill('2026/12/19');
      await dateFrom.press('Enter');
      await dateFrom
        .locator('xpath=..')
        .locator('[data-part="trigger"]')
        .click();
      // カレンダーは左の列に切り取られず、選んでも絞り込みは閉じない
      const day = page.locator(
        '[data-scope="date-picker"][data-part="table-cell-trigger"][data-value="2026-12-20"]:visible',
      );
      await day.click();
      await expect(dialog).toBeVisible();
      await expect(dateFrom).toHaveValue('2026/12/20');
      await apply.click();
      await expect(dialog).toBeHidden();
      await expect(rows).toHaveCount(2);
      await expect(rows.first()).toHaveAttribute('href', /dateFrom=2026-12-20/);
    });

    await test.step('続きがあるときは、もっと見るで残りを読み込む', async () => {
      await openStory(page, 'pages-recruitments-詳細--list-has-more', desktop);
      await expect(rows).toHaveCount(2);
      await list
        .getByRole('button', { name: 'もっと見る', exact: true })
        .click();
      await expect(rows).toHaveCount(4);
    });

    await test.step('取得に失敗したときは、再試行で一覧を取り直す', async () => {
      await openStory(
        page,
        'pages-recruitments-詳細--list-retry-recovers',
        desktop,
      );
      const alert = list.getByRole('alert');
      await expect(alert).toContainText('一覧を取得できませんでした');
      await alert.getByRole('button', { name: '再試行', exact: true }).click();
      await expect(rows).toHaveCount(4);
      await expect(alert).toBeHidden();
    });
  },
);
