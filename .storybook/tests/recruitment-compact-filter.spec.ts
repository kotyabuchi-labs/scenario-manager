import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openDetail = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(
    `/iframe.html?id=${encodeURIComponent('pages-recruitments-詳細--default')}&viewMode=story`,
  );
  const list = page.getByRole('navigation', { name: '募集', exact: true });
  await expect(list.getByRole('listitem')).toHaveCount(4, { timeout: 30_000 });
  return {
    list,
    rows: list.getByRole('listitem').getByRole('link'),
    trigger: list.getByRole('button', { name: /^絞り込み/ }),
    dialog: page.getByRole('dialog', { name: '絞り込み', exact: true }),
    detail: page.getByRole('article'),
  };
};

test(
  '募集詳細の左の絞り込みは左の列に重なって開き、右の詳細はそのまま操作できる',
  {
    tag: [
      '@case:storybook-recruitment-compact-filter-open',
      '@variant:compact-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { list, trigger, dialog, detail } = await openDetail(page);
    await trigger.click();
    await expect(dialog).toBeVisible();

    const [listBox, dialogBox, detailBox] = await Promise.all([
      list.boundingBox(),
      dialog.boundingBox(),
      detail.boundingBox(),
    ]);
    if (!listBox || !dialogBox || !detailBox)
      throw new Error('左の一覧・絞り込み・詳細のどれかが表示されていません');
    expect(dialogBox).toEqual(listBox);
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(detailBox.x);

    // 左の列の置き換えなので、右の詳細を読んだり入力したりしても閉じない
    const chip = dialog.getByRole('button', {
      name: 'シノビガミ',
      exact: true,
    });
    await chip.click();
    await page.mouse.click(detailBox.x + 4, detailBox.y + 4);
    const message = detail.getByRole('textbox');
    await message.click();
    await expect(message).toBeFocused();
    await page.keyboard.type('参加したいです');
    await expect(message).toHaveValue('参加したいです');
    await expect(dialog).toBeVisible();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
  },
);

test(
  '募集詳細の左の絞り込みは、Tab で詳細へ移っても閉じず、適用できない理由を見える位置に出す',
  {
    tag: [
      '@case:storybook-recruitment-compact-filter-keyboard',
      '@variant:compact-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { rows, trigger, dialog, detail } = await openDetail(page);
    await trigger.click();
    const chip = dialog.getByRole('button', {
      name: 'シノビガミ',
      exact: true,
    });
    await chip.click();

    await test.step('最後のボタンから Tab で詳細へ移っても、開いたまま選んだ条件が残る', async () => {
      await dialog
        .getByRole('button', { name: 'この条件で表示', exact: true })
        .focus();
      await page.keyboard.press('Tab');
      await expect(detail.locator(':focus')).toHaveCount(1);
      await expect(dialog).toBeVisible();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
    });

    await test.step('開催日の欄が隠れていても、範囲のエラーが見える位置に出る', async () => {
      await page.setViewportSize({ width: 1920, height: 480 });
      const end = dialog.getByRole('textbox', { name: /開催日の終了/ });
      await end.fill('2026/12/10');
      await end.press('Tab');
      const keyword = dialog.getByRole('searchbox', { name: 'キーワード' });
      await keyword.click();
      await expect(end).not.toBeInViewport();
      await keyword.press('Enter');
      const alert = dialog.getByRole('alert');
      await expect(alert).toHaveText('開催日の範囲が正しくありません');
      await expect(alert).toBeInViewport({ ratio: 1 });
      await expect(rows).toHaveCount(4);
    });
  },
);

test(
  '募集詳細の左の絞り込みは、適用せずに閉じると変更を捨て、開いたボタンにフォーカスを戻す',
  {
    tag: [
      '@case:storybook-recruitment-compact-filter-close',
      '@variant:compact-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { rows, trigger, dialog } = await openDetail(page);
    const chip = dialog.getByRole('button', {
      name: 'シノビガミ',
      exact: true,
    });
    const closeWays = {
      Esc: () => page.keyboard.press('Escape'),
      閉じるボタン: () =>
        dialog
          .getByRole('button', { name: '絞り込みを閉じる', exact: true })
          .click(),
    };

    for (const [name, close] of Object.entries(closeWays)) {
      await test.step(name, async () => {
        await trigger.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'false');
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        await close();
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        await expect(rows).toHaveCount(4);
      });
    }

    await test.step('開き直すと変える前の条件に戻っていて、「この条件で表示」でも元のボタンに戻る', async () => {
      await trigger.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await chip.click();
      await dialog
        .getByRole('button', { name: 'この条件で表示', exact: true })
        .click();
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(rows).toHaveCount(1);
    });
  },
);
