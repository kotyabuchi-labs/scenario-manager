import { expect, test } from '@playwright/test';

const viewports = [
  {
    variant: 'desktop-1920',
    story: 'pages-users-詳細--own-profile',
    size: { width: 1920, height: 1080 },
  },
  {
    variant: 'mobile-390',
    story: 'pages-users-詳細--own-profile-mobile',
    size: { width: 390, height: 844 },
  },
] as const;

for (const { variant, story, size } of viewports) {
  test(
    `遊んだセッションの役割は、矢印キーだけでも、押しても選べる（${variant}）`,
    {
      tag: [
        '@case:storybook-user-history-role-filter',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(`/iframe.html?id=${story}&viewMode=story`);
      const history = page.getByRole('region', { name: '遊んだセッション' });
      const filter = history.getByRole('radiogroup', {
        name: '役割で絞り込む',
      });
      const role = (name: string) =>
        filter.getByRole('radio', { name, exact: true });
      const rows = history.getByRole('link');
      const expectSelected = async (name: 'すべて' | 'GM' | 'PL') => {
        await expect(role(name)).toBeChecked();
        await expect(filter.getByRole('radio', { checked: true })).toHaveCount(
          1,
        );
      };

      await expect(rows.first()).toBeVisible({ timeout: 30_000 });
      const total = await rows.count();
      await expectSelected('すべて');

      // 選んでいる項目から前へ出て Tab で入り直し、キーボードだけで届くことを見る
      await role('すべて').focus();
      await page.keyboard.press('Shift+Tab');
      await expect(role('すべて')).not.toBeFocused();
      await page.keyboard.press('Tab');
      await expect(role('すべて')).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expectSelected('GM');
      await expect(role('GM')).toBeFocused();
      await expect.poll(() => rows.count()).toBeLessThan(total);
      const keeperCount = await rows.count();
      expect(keeperCount).toBeGreaterThan(0);

      await page.keyboard.press('ArrowRight');
      await expectSelected('PL');
      await expect(rows).toHaveCount(total - keeperCount);

      await filter.getByText('すべて', { exact: true }).click();
      await expectSelected('すべて');
      await expect(rows).toHaveCount(total);
    },
  );
}
