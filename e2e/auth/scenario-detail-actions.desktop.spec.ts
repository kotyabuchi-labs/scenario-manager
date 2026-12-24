import { expect, test } from '@playwright/test';
import { isNil } from 'ramda';

import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenariosPage } from '../pages/scenarios-page';

import type { BrowserContext } from '@playwright/test';

/**
 * シナリオ詳細のプレイ済み切り替えのE2Eテスト
 *
 * PC とスマホが同じ認証ユーザーで同時に切り替えると押下状態が競合するため、PC だけで流す。
 */
test.describe('シナリオ詳細 認証済みアクション（PC）', () => {
  let playedState:
    | {
        url: string;
        initialPressed: 'true' | 'false';
        storageState: Awaited<ReturnType<BrowserContext['storageState']>>;
      }
    | undefined;

  test.beforeEach(async ({ page }) => {
    const scenariosPage = new ScenariosPage(page);
    // お気に入りの切り替えと同じシナリオの行を同時に作らないよう、別のシナリオを開く
    await scenariosPage.goto('?sort=oldest');
    await scenariosPage.clickScenarioCard(1);
    await page.waitForURL(/\/scenarios\/01[A-Za-z0-9]{24}/);
  });

  // 切り替えた押下状態を元に戻し、後続のテストへ残さない
  test.afterAll(async ({ browser }) => {
    if (isNil(playedState)) return;
    const { url, initialPressed, storageState } = playedState;
    playedState = undefined;
    const page = await browser.newPage({ storageState });
    try {
      await page.goto(url);
      const { playedToggle } = new ScenarioDetailPage(page);
      await expect(playedToggle).toHaveAttribute(
        'aria-pressed',
        /^(true|false)$/,
      );
      const currentPressed = await playedToggle.getAttribute('aria-pressed');
      if (currentPressed !== initialPressed) {
        await playedToggle.click();
        await expect(playedToggle).toHaveAttribute('aria-busy', 'false');
        await page.reload();
      }
      await expect(playedToggle).toHaveAttribute(
        'aria-pressed',
        initialPressed,
      );
    } finally {
      await page.close();
    }
  });

  test(
    'プレイ済みを切り替えるとログインユーザーの押下状態が保存される',
    {
      tag: [
        '@case:redesign-auth-scenario-played-toggle',
        '@variant:toggle-persist',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const { playedToggle, playedCount } = new ScenarioDetailPage(page);
      const initialPressed = await playedToggle.getAttribute('aria-pressed');
      if (initialPressed !== 'true' && initialPressed !== 'false') {
        throw new Error('プレイ済みボタンの初期状態を取得できません');
      }
      playedState = {
        url: page.url(),
        initialPressed,
        storageState: await page.context().storageState(),
      };

      await expect(playedCount).toHaveText(/^\d+人$/);
      const initialCount = Number.parseInt(await playedCount.innerText(), 10);
      const updatedPressed = initialPressed === 'true' ? 'false' : 'true';
      const updatedCount = initialCount + (updatedPressed === 'true' ? 1 : -1);
      // 付ける・外すの両方向で、再読み込み後の押下状態と人数を確かめる
      for (const { pressed, count } of [
        { pressed: updatedPressed, count: updatedCount },
        { pressed: initialPressed, count: initialCount },
      ]) {
        await playedToggle.click();
        await expect(playedToggle).toHaveAttribute('aria-pressed', pressed);
        await expect(playedToggle).toHaveAttribute('aria-busy', 'false');
        await page.reload();
        await expect(playedToggle).toHaveAttribute('aria-pressed', pressed);
        await expect(playedCount).toHaveText(`${count}人`);
      }
    },
  );
});
