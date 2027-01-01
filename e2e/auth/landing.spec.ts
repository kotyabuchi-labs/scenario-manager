import { expect, test } from '@playwright/test';

test(
  'ログイン済みではトップの3か所が「ホームへ」になり、それぞれホームへ移動できる',
  {
    tag: [
      '@case:landing-authenticated-home',
      '@variant:member',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const home = { name: 'ホームへ', exact: true } as const;
    const places = [
      { label: 'ヘッダー', scope: () => page.getByRole('banner') },
      {
        label: 'ヒーロー',
        scope: () =>
          page.getByRole('region', { name: /TRPGセッションを\s*もっと快適に/ }),
      },
      {
        label: '締めくくり',
        scope: () =>
          page.getByRole('region', { name: 'さあ、はじめよう', exact: true }),
      },
    ];

    for (const { label, scope } of places) {
      await test.step(`${label}の「ホームへ」でホームへ移動する`, async () => {
        await page.goto('/');
        await expect(
          scope().getByRole('button', { name: /^(ログイン|はじめる)$/ }),
        ).toHaveCount(0);
        await scope().getByRole('link', home).click();
        await expect(page).toHaveURL('/home');
      });
    }
  },
);
