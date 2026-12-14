import { expect, test } from '@playwright/test';

test(
  'シナリオ検索の3条件を1つずつ切り替えられる',
  {
    tag: [
      '@case:storybook-session-scenario-search-filters',
      '@variant:smart-filters',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const story = 'pages-sessions-詳細--default';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
    );
    const detail = page.getByRole('region', {
      name: 'セッション詳細',
      exact: true,
    });
    const closeRecruiting = detail.getByRole('button', {
      name: '募集を締め切る',
      exact: true,
    });
    const recruitingDialog = page.getByRole('alertdialog', {
      name: '募集を締め切りますか？',
      exact: true,
    });
    await test.step('募集締切の確認をEscapeで閉じる', async () => {
      await closeRecruiting.click();
      await expect(recruitingDialog).toBeVisible();
      await expect(recruitingDialog).toHaveAttribute('data-scope', 'dialog');
      await page.keyboard.press('Escape');
      await expect(recruitingDialog).toBeHidden();
    });
    await test.step('募集締切の確認を開き直してキャンセルする', async () => {
      await closeRecruiting.click();
      await expect(recruitingDialog).toBeVisible();
      await recruitingDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(recruitingDialog).toBeHidden();
      await expect(closeRecruiting).toBeVisible();
    });

    await detail
      .getByRole('button', { name: '基本情報を編集', exact: true })
      .click();
    const changeScenario = detail.getByRole('button', {
      name: 'シナリオを変更',
      exact: true,
    });
    await changeScenario.click();
    const searchDialog = page.getByRole('dialog', {
      name: 'シナリオを選ぶ',
      exact: true,
    });
    const filters = searchDialog.getByRole('group', {
      name: 'スマートフィルタ',
      exact: true,
    });
    const names = ['PLが未プレイ', 'GMが回せる', 'メンバーが保有'];
    const chip = (name: string) =>
      filters.getByRole('button', { name, exact: true });

    for (const name of names) {
      await test.step(`${name}だけをオフにして元に戻す`, async () => {
        await expect(chip(name)).toHaveAttribute('aria-pressed', 'true');
        await chip(name).click();
        await expect(chip(name)).toHaveAttribute('aria-pressed', 'false');
        for (const unchanged of names.filter((option) => option !== name)) {
          await expect(chip(unchanged)).toHaveAttribute('aria-pressed', 'true');
        }
        await chip(name).click();
        await expect(chip(name)).toHaveAttribute('aria-pressed', 'true');
      });
    }

    await test.step('シナリオ選択をEscapeで閉じる', async () => {
      await expect(searchDialog).toHaveAttribute('data-scope', 'dialog');
      await page.keyboard.press('Escape');
      await expect(searchDialog).toBeHidden();
    });
    await test.step('シナリオ選択を開き直してキャンセルする', async () => {
      await changeScenario.click();
      await expect(searchDialog).toBeVisible();
      await searchDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(searchDialog).toBeHidden();
      await expect(changeScenario).toBeVisible();
    });
  },
);
