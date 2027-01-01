import { expect, test } from '@playwright/test';

import { pauseMockActions } from './pauseMockActions';

test(
  'GMはPC番号をキーボードで選べ、重なった番号は両方の欄のエラーで分かる',
  {
    tag: [
      '@case:storybook-session-player-slots',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(
      `/iframe.html?id=${encodeURIComponent('pages-sessions-詳細-components-participantssection--player-slots')}&viewMode=story`,
    );
    const selectOf = (name: string) =>
      page.getByRole('combobox', {
        name: `${name}さんが担当するPC`,
        exact: true,
      });
    const amemiya = selectOf('雨宮');
    const kuro = selectOf('kuro');
    await expect(amemiya).toHaveText('PC2', { timeout: 30_000 });

    await test.step('開くと、ほかの人が担当している番号に名前が添えられている', async () => {
      await amemiya.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('option')).toHaveText([
        '自動',
        'PC1kuroが担当',
        'PC2',
        'PC3',
        'PC4',
      ]);
    });

    await test.step('同じ番号を選ぶと、両方の欄がエラーになる', async () => {
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await expect(amemiya).toBeFocused();
      await expect(amemiya).toHaveText('PC1');
      for (const [select, message] of [
        [amemiya, 'PC1がkuroさんと重なっています'],
        [kuro, 'PC1が雨宮さんと重なっています'],
      ] as const) {
        await expect(select).toHaveAttribute('aria-invalid', 'true');
        await expect(select).toHaveAccessibleDescription(new RegExp(message));
        await expect(page.getByText(message)).toBeVisible();
      }
    });

    await test.step('もう片方を選び直すと、エラーが消えて2人とも入れ替わる', async () => {
      await kuro.click();
      const option = page.getByRole('option', { name: 'PC2', exact: true });
      await expect(option).toBeVisible();
      // Story では、入れ替わった番号は保存中だけ出る
      await pauseMockActions(page);
      await option.click();
      // 欄を閉じてフォーカスを戻す処理はタイマーで動く。モックの待ちが終わらない分だけ時計を進める
      await page.clock.runFor(100);
      await expect(page.getByText('重なっています')).toHaveCount(0);
      await expect(kuro).toHaveText('PC2');
      await expect(amemiya).toHaveText('PC1');
      await expect(kuro).toBeFocused();
    });
  },
);
