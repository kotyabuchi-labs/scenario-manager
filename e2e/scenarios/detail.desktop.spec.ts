import { expect, test } from '@playwright/test';
import { isNil } from 'ramda';

import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenariosPage } from '../pages/scenarios-page';

/**
 * シナリオ詳細の PC 2ペイン表示のE2Eテスト
 */
test.describe('シナリオ詳細（PC）', () => {
  test(
    '1440pxの2ペインでは右列に目次と次回の開催を表示する',
    {
      tag: [
        '@case:redesign-scenario-detail-wide-aside',
        '@variant:toc-and-next-session',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const scenariosPage = new ScenariosPage(page);
      const detailPage = new ScenarioDetailPage(page);
      await scenariosPage.goto();
      await scenariosPage.clickScenarioCard(0);
      await expect(scenariosPage.listPane).toBeVisible();
      const aside = detailPage.pane;
      const toc = aside.getByRole('navigation', { name: '目次', exact: true });
      await expect(toc).toBeVisible();
      await expect(detailPage.tocTrigger).toBeHidden();
      await expect(
        toc.getByRole('link', { name: '基本情報', exact: true }),
      ).toHaveAttribute('href', '#info');
      const overviewLink = toc.getByRole('link', { name: '概要', exact: true });
      if (await detailPage.overviewHeading.isVisible()) {
        await expect(overviewLink).toHaveAttribute('href', '#overview');
      } else {
        await expect(overviewLink).toHaveCount(0);
      }

      const upcomingSession = detailPage.article
        .getByRole('region', { name: '関連セッション', exact: true })
        .getByRole('link', { name: /開催予定/ })
        .first();
      if (await upcomingSession.isVisible()) {
        await expect(detailPage.nextSessionHeading).toBeVisible();
        const nextSession = aside.getByRole('region', {
          name: '次回の開催',
          exact: true,
        });
        const href = await upcomingSession.getAttribute('href');
        if (isNil(href))
          throw new Error('開催予定のセッションのURLがありません');
        await expect(nextSession.getByRole('link')).toHaveAttribute(
          'href',
          href,
        );
      } else {
        await expect(detailPage.nextSessionHeading).toHaveCount(0);
      }
    },
  );
});
