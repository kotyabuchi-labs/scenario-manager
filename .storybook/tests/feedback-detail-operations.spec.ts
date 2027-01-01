import { expect, test } from '@playwright/test';

import {
  mockDuplicateFeedback,
  mockFeedbackContext,
  mockFeedbackDetail,
} from '../../src/app/(main)/feedback/__mocks__/feedbackDetailMocks';
import { authorFeedback } from '../../src/app/(main)/feedback/__mocks__/feedbackMocks';
import { finishMockActions, pauseMockActions } from './pauseMockActions';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
  const detail = page.getByRole('region', {
    name: 'フィードバック詳細',
    exact: true,
  });
  await expect(detail).toBeVisible({ timeout: 15_000 });
  return detail;
};

/** 詳細の左に出す縮めた一覧。 */
const compactList = (page: Page) =>
  page.getByRole('navigation', { name: 'フィードバック', exact: true });

/** 見えない input の上に見た目の部品が重なるので、ラベルを押して選ぶ。 */
const pickRadio = async (group: Locator, label: string) => {
  await group.locator('label').filter({ hasText: label }).click();
  await expect(
    group.getByRole('radio', { name: new RegExp(`^${label}`) }),
  ).toBeChecked();
};

test(
  '詳細を開いた縮めた一覧で、行のリンクと絞り込みのシートを使える',
  {
    tag: [
      '@case:storybook-feedback-detail-compact-list',
      '@variant:detail-list-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-詳細--as-user');
    const list = compactList(page);
    const rows = list.getByRole('link').filter({ hasNotText: '一覧に戻る' });
    await expect(rows).toHaveCount(5, { timeout: 15_000 });

    await test.step('行は詳細へのリンクで、開いている投稿の行が現在のページになる', async () => {
      const current = list.getByRole('link', {
        name: mockFeedbackDetail.title,
        exact: true,
      });
      await expect(current).toHaveAttribute(
        'href',
        `/feedback/${mockFeedbackDetail.feedbackId}`,
      );
      await expect(current).toHaveAttribute('aria-current', 'page');
    });

    await test.step('絞り込みのシートで種類と「自分の投稿だけ」を変え、クリアで戻す', async () => {
      await list.getByRole('button', { name: '絞り込み', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });
      await expect(sheet).toBeVisible();
      const category = sheet.getByRole('radiogroup', {
        name: '種類',
        exact: true,
      });
      await pickRadio(category, '機能要望');
      await expect(
        sheet.getByRole('button', { name: '2件を表示', exact: true }),
      ).toBeVisible();
      await sheet
        .locator('label')
        .filter({ hasText: '自分の投稿だけ' })
        .click();
      await expect(
        sheet.getByRole('switch', { name: '自分の投稿だけ', exact: true }),
      ).toBeChecked();
      await expect(
        sheet.getByRole('button', { name: '1件を表示', exact: true }),
      ).toBeVisible();
      await sheet
        .getByRole('button', { name: '条件をクリア', exact: true })
        .click();
      await expect(
        sheet.getByRole('button', { name: '5件を表示', exact: true }),
      ).toBeVisible();
      await expect(
        category.getByRole('radio', { name: /^すべて/ }),
      ).toBeChecked();
    });

    await test.step('件数のボタンでシートを閉じ、選んだ条件の一覧に戻る', async () => {
      const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });
      await pickRadio(
        sheet.getByRole('radiogroup', { name: '種類', exact: true }),
        '不具合',
      );
      await sheet
        .getByRole('button', { name: '2件を表示', exact: true })
        .click();
      await expect(sheet).toBeHidden();
      await expect(rows).toHaveCount(2);
    });
  },
);

test(
  'スマホの詳細の「一覧に戻る」は一覧へのリンクになる',
  {
    tag: [
      '@case:storybook-feedback-detail-back-link',
      '@variant:detail-back-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-feedback-詳細--mobile', {
      width: 390,
      height: 844,
    });
    await expect(
      detail.getByRole('link', { name: '一覧に戻る', exact: true }),
    ).toHaveAttribute('href', '/feedback');
  },
);

test(
  '詳細を開いた縮めた一覧の取得に失敗したら再試行で出し、「もっと見る」で続きを読み込む',
  {
    tag: [
      '@case:storybook-feedback-detail-list-retry-load-more',
      '@variant:detail-list-retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-詳細--list-recovers-on-retry');
    const list = compactList(page);
    const rows = list.getByRole('listitem');
    const alert = list
      .getByRole('alert')
      .filter({ hasText: '一覧を取得できませんでした' });

    await expect(alert).toBeVisible({ timeout: 15_000 });
    await alert.getByRole('button', { name: '再試行', exact: true }).click();
    await expect(rows).toHaveCount(20, { timeout: 15_000 });
    await expect(alert).toBeHidden();

    await list.getByRole('button', { name: 'もっと見る', exact: true }).click();
    await expect(rows).toHaveCount(25, { timeout: 15_000 });
    await expect(
      list.getByRole('button', { name: 'もっと見る', exact: true }),
    ).toBeHidden();
  },
);

test(
  '作者が編集ダイアログで種類と入力を変えられ、削除確認は入力で確定を押せるようになり、閉じきると入力が空に戻る',
  {
    tag: [
      '@case:storybook-feedback-author-actions',
      '@variant:author-actions-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-feedback-詳細--as-author');
    await expect(
      detail.getByRole('heading', { level: 1, name: authorFeedback.title }),
    ).toBeVisible();

    await test.step('編集を開き、種類を変えると入力欄の例文がその種類のものになる', async () => {
      await detail
        .getByRole('button', { name: 'このフィードバックを編集', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'フィードバックを編集',
        exact: true,
      });
      await expect(dialog).toBeVisible();
      const title = dialog.getByRole('textbox', { name: 'タイトル必須' });
      await expect(title).toHaveAttribute(
        'placeholder',
        '例: スマホで募集を絞り込みたい',
      );
      await pickRadio(
        dialog.getByRole('radiogroup', { name: '種類', exact: true }),
        '不具合',
      );
      await expect(title).toHaveAttribute(
        'placeholder',
        '例: 募集一覧でシステムを2つ選ぶと、1件も出なくなる',
      );
    });

    await test.step('タイトルと詳細を空にして更新すると、それぞれ入力を求める', async () => {
      const dialog = page.getByRole('dialog', {
        name: 'フィードバックを編集',
        exact: true,
      });
      await dialog.getByRole('textbox', { name: 'タイトル必須' }).fill('');
      await dialog.getByRole('textbox', { name: '詳細必須' }).fill('');
      await dialog
        .getByRole('button', { name: '更新する', exact: true })
        .click();
      await expect(
        dialog.getByText('タイトルを入力してください', { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByText('詳細を入力してください', { exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });

    await test.step('削除確認は確認の語を入れると確定を押せるようになり、閉じきると入力が空に戻る', async () => {
      const remove = detail.getByRole('button', {
        name: 'このフィードバックを削除',
        exact: true,
      });
      await remove.click();
      const confirm = page.getByRole('alertdialog', {
        name: 'フィードバックを削除しますか？',
        exact: true,
      });
      await expect(confirm).toBeVisible();
      const typed = confirm.getByRole('textbox', {
        name: '確認のため「削除する」と入力してください',
        exact: true,
      });
      const submit = confirm.getByRole('button', {
        name: '削除する',
        exact: true,
      });
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
      await typed.fill('削除する');
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
      await confirm
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(confirm).toBeHidden();

      await remove.click();
      await expect(confirm).toBeVisible();
      await expect(typed).toHaveValue('');
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
    });
  },
);

test(
  '運営が管理者設定でステータス・優先度・運営メモを変えて保存できる',
  {
    tag: [
      '@case:storybook-feedback-admin-settings',
      '@variant:moderator-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-feedback-詳細--as-moderator');
    const admin = detail.getByRole('region', {
      name: '管理者設定',
      exact: true,
    });
    const status = admin.getByRole('radiogroup', {
      name: 'ステータスを変更',
      exact: true,
    });
    const priority = admin.getByRole('radiogroup', {
      name: '優先度',
      exact: true,
    });

    await expect(
      status.getByRole('radio', { name: '対応予定', exact: true }),
    ).toBeChecked();
    await status.getByRole('radio', { name: '対応中', exact: true }).click();
    await expect(
      status.getByRole('radio', { name: '対応中', exact: true }),
    ).toBeChecked();

    await expect(
      priority.getByRole('radio', { name: '高', exact: true }),
    ).toBeChecked();
    await priority.getByRole('radio', { name: '未設定', exact: true }).click();
    await expect(
      priority.getByRole('radio', { name: '未設定', exact: true }),
    ).toBeChecked();

    const note = admin.getByRole('textbox', {
      name: '運営メモ（非公開）',
      exact: true,
    });
    await note.fill('来週のリリースで対応します。');
    await admin.getByRole('button', { name: '保存', exact: true }).click();
    await expect(admin.getByText('保存しました', { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(note).toHaveValue('来週のリリースで対応します。');
    await expect(
      status.getByRole('radio', { name: '対応中', exact: true }),
    ).toBeChecked();
  },
);

test(
  'コメント欄に書いて送ると一覧に出て、送れたら入力欄が空になる',
  {
    tag: [
      '@case:storybook-feedback-comment-input',
      '@variant:no-comments-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(page, 'pages-feedback-詳細--no-comments');
    const comment = detail.getByRole('textbox', {
      name: 'コメント',
      exact: true,
    });
    await comment.fill('夜のセッションで助かります');
    // Story では、送ったコメントは送信中だけ一覧に出る
    await pauseMockActions(page);
    await detail
      .getByRole('button', { name: 'コメントする', exact: true })
      .click();
    await expect(
      detail.getByText('夜のセッションで助かります', { exact: true }),
    ).toBeVisible();
    await finishMockActions(page);
    await expect(comment).toHaveValue('', { timeout: 15_000 });
  },
);

for (const { variant, viewport } of [
  { variant: 'desktop', viewport: desktop },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
]) {
  test(
    `取得できなかった投票の状態・統合元・コメントを、${viewport.width}pxで取り直せる`,
    {
      tag: [
        '@case:storybook-feedback-detail-parts-load-error',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      for (const subject of ['投票の状態', '統合された投稿', 'コメント']) {
        await test.step(`${subject}の「再試行」で取り直す`, async () => {
          const detail = await openStory(
            page,
            'pages-feedback-詳細--parts-load-error',
            viewport,
          );
          const message = `${subject}を取得できませんでした`;
          const status = detail.getByText(message, { exact: true });
          // どの「再試行」も同じ名前なので、失敗の文を説明に持つものを選ぶ
          const retry = detail.locator(
            `button[aria-describedby="${await status.getAttribute('id')}"]`,
          );
          await expect(retry).toHaveAccessibleName('再試行');
          await expect(
            detail.getByRole('button', { name: '投票する' }),
          ).toHaveCount(0);
          await expect(
            detail.getByText('まだコメントはありません'),
          ).toHaveCount(0);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(viewport.width);

          await pauseMockActions(page);
          await retry.click();
          await expect(detail.getByText('読み込んでいます')).toBeVisible();
          await finishMockActions(page);
          await expect(status).toBeVisible();

          await retry.click();
          await expect(
            detail.getByRole('button', { name: '投票する' }),
          ).toBeVisible();
          await expect(
            detail.getByRole('link', { name: mockDuplicateFeedback.title }),
          ).toBeVisible();
          await expect(
            detail.getByRole('button', { name: '再試行' }),
          ).toHaveCount(0);
        });
      }
    },
  );
}

test(
  '統合された投稿は、それぞれの詳細へのリンクになる',
  {
    tag: [
      '@case:storybook-feedback-merged-links',
      '@variant:merged-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const detail = await openStory(
      page,
      'pages-feedback-詳細--merged-feedback',
    );
    const merged = detail.getByRole('region', {
      name: '統合された投稿',
      exact: true,
    });
    await expect(
      merged.getByRole('link', {
        name: mockDuplicateFeedback.title,
        exact: true,
      }),
    ).toHaveAttribute('href', `/feedback/${mockDuplicateFeedback.feedbackId}`);
  },
);

test(
  '添付画像を読み込めないときは代わりの文を出す',
  {
    tag: [
      '@case:storybook-feedback-screenshot-load-error',
      '@variant:screenshot-error-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.route('**/storybook/scenario-umibe.jpg', (route) =>
      route.abort(),
    );
    const detail = await openStory(
      page,
      'pages-feedback-詳細--with-screenshot',
    );
    await expect(
      detail.getByText('スクリーンショットを表示できませんでした', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      detail.getByRole('link', {
        name: 'スクリーンショットを新しいタブで開く',
        exact: true,
      }),
    ).toBeHidden();
  },
);

test(
  '運営は「送ったときの情報」から、ページと GitHub のコミットを別タブで開ける',
  {
    tag: [
      '@case:storybook-feedback-detail-context-links',
      '@variant:moderator-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 外部のサイトには通信せず、開こうとした先だけを確かめる
    await page
      .context()
      .route(/example\.com|github\.com/, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<p>開いた先</p>' }),
      );
    const detail = await openStory(page, 'pages-feedback-詳細--as-moderator');
    const context = detail.getByRole('region', {
      name: '送ったときの情報',
      exact: true,
    });
    const { pageUrl, appVersion } = mockFeedbackContext;

    for (const [name, url] of [
      [pageUrl, pageUrl],
      [
        '5e895ce',
        `https://github.com/kotyabuchi-labs/scenario-manager/commit/${appVersion}`,
      ],
    ] as const) {
      const opened = page.waitForEvent('popup');
      await context
        .getByRole('link', { name: `${name}（別タブで開く）`, exact: true })
        .click();
      await expect(await opened).toHaveURL(url);
    }
  },
);
