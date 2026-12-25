import { expect, test } from '@playwright/test';

const viewports = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

for (const { variant, viewport } of viewports) {
  test(
    `ホームの最近のアクティビティを${viewport.width}pxで種類ごとに絞り込む`,
    {
      tag: [
        '@case:storybook-home-activity-filter',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(
        '/iframe.html?id=pages-home-ホーム--default&viewMode=story',
      );
      const activity = page.getByRole('region', {
        name: '最近のアクティビティ',
        exact: true,
      });
      const panel = activity.getByRole('tabpanel');
      await expect(panel).toHaveAccessibleName('すべて');
      await expect(panel.getByRole('listitem')).toHaveCount(5);

      await activity
        .getByRole('tab', { name: 'シナリオ', exact: true })
        .click();
      await expect(panel).toHaveAccessibleName('シナリオ');
      await expect(panel.getByRole('listitem')).toHaveCount(2);
      await expect(
        panel.getByText('シナリオ更新', { exact: true }),
      ).toHaveCount(1);
      await expect(panel.getByText('レビュー', { exact: true })).toHaveCount(1);
    },
  );
}
