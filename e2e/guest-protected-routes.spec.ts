import { expect, test } from '@playwright/test';

// これらの画面は、ログインしてからセッションのデータを取得する。
const sessionPath = '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV';
const routes = [
  {
    path: '/feedback',
    heading: 'フィードバック',
    message: 'フィードバックを見るにはログインが必要です',
  },
  {
    path: `${sessionPath}/applications`,
    heading: '参加申請管理',
    message: '参加申請を管理するにはログインが必要です',
  },
  {
    path: `${sessionPath}/schedule/availability`,
    heading: 'スケジュールの提出',
    message: 'スケジュールを提出するにはログインが必要です',
  },
  {
    path: `${sessionPath}/schedule/confirm`,
    heading: '日程確定',
    message: '日程を確定するにはログインが必要です',
  },
];

test(
  '未ログインで4画面の案内を開き直し、トップへ戻れる',
  {
    tag: [
      '@case:guest-protected-route-prompts',
      '@variant:guest-direct-navigation',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const loginName = 'ログイン / 新規登録';
    const prompt = page.getByRole('dialog', { name: loginName, exact: true });
    const dismiss = prompt.getByRole('button', { name: 'あとで', exact: true });

    for (const { path, heading, message } of routes) {
      await test.step(`「${heading}」の案内を開き直し、トップへ戻る`, async () => {
        await page.goto(path);

        await expect(prompt).toBeVisible();
        await expect(prompt.getByText(message, { exact: true })).toBeVisible();
        await expect(page).toHaveURL(path);
        await dismiss.click();
        await expect(prompt).toBeHidden();

        const region = page.getByRole('region', { name: heading, exact: true });
        await expect(
          region.getByRole('heading', { name: heading, exact: true, level: 1 }),
        ).toBeVisible();
        await expect(region.getByText(message, { exact: true })).toBeVisible();
        await region
          .getByRole('button', { name: loginName, exact: true })
          .click();

        await expect(prompt).toBeVisible();
        await expect(prompt.getByText(message, { exact: true })).toBeVisible();
        await expect(page).toHaveURL(path);
        await dismiss.click();
        await expect(prompt).toBeHidden();

        const top = region.getByRole('link', {
          name: 'トップへ戻る',
          exact: true,
        });
        await expect(top).toHaveAttribute('href', '/');
        await top.click();
        await expect(page).toHaveURL('/');
      });
    }
  },
);
