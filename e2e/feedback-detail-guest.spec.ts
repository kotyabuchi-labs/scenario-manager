import { expect, test } from '@playwright/test';

test(
  '未ログインでフィードバック詳細の案内を開き直し、トップへ戻れる',
  {
    tag: [
      '@case:feedback-detail-guest-prompt',
      '@variant:guest-direct-navigation',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 詳細ルートはIDの形式を確認してから、未ログイン向けの表示を返す。
    const detailPath = '/feedback/01ARZ3NDEKTSV4RRFFQ69G5FAV';
    const message = 'フィードバックの詳細を見るにはログインが必要です';
    await page.goto(detailPath);

    const prompt = page.getByRole('dialog', {
      name: 'ログイン / 新規登録',
      exact: true,
    });
    const dismiss = prompt.getByRole('button', {
      name: 'あとで',
      exact: true,
    });
    const detail = page.getByRole('region', {
      name: 'フィードバック詳細',
      exact: true,
    });

    await test.step('詳細を開くとフィードバック専用の案内が出る', async () => {
      await expect(prompt).toBeVisible();
      await expect(prompt).toContainText(message);
      await dismiss.click();
      await expect(prompt).toBeHidden();
      await expect(
        detail.getByRole('heading', {
          name: 'フィードバック詳細',
          exact: true,
          level: 1,
        }),
      ).toBeVisible();
    });

    await test.step('詳細のボタンから同じ案内を開き直す', async () => {
      await detail
        .getByRole('button', { name: 'ログイン / 新規登録', exact: true })
        .click();
      await expect(prompt).toBeVisible();
      await expect(prompt).toContainText(message);
      await expect(page).toHaveURL((url) => url.pathname === detailPath);
      await dismiss.click();
      await expect(prompt).toBeHidden();
    });

    await test.step('詳細からトップに戻る', async () => {
      const top = detail.getByRole('link', {
        name: 'トップへ戻る',
        exact: true,
      });
      await expect(top).toHaveAttribute('href', '/');
      await top.click();
      await expect(page).toHaveURL(
        (url) => url.pathname === '/' && !url.search,
      );
    });
  },
);
