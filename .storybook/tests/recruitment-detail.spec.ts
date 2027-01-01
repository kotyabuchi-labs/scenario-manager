import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
  // storybook dev のときだけ出る Agentation のツールバーが、スマホ幅で
  // シート下端のボタンに重なるので隠す（storybook build には出ない）。
  await page.addStyleTag({
    content: '[data-feedback-toolbar] { display: none !important; }',
  });
};

for (const { width, height, opensSheet } of [
  { width: 1920, height: 1080, opensSheet: false },
  { width: 390, height: 844, opensSheet: true },
]) {
  const viewport = { width, height };

  test(
    `募集一覧のカードを確認し、キーワードを適用・解除する ${viewport.width}px`,
    {
      tag: [
        '@case:storybook-recruitment-list-card-filter',
        `@variant:list-${viewport.width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const apiRequests: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('/api/sessions/'))
          apiRequests.push(request.url());
      });
      await openStory(page, 'pages-recruitments-一覧--default');
      await test.step('絞り込み前の募集カードと詳細リンク', async () => {
        const cards = page.getByRole('article');
        await expect(cards).toHaveCount(4);
        await expect(cards.first()).toHaveCSS('border-width', '0px');
        const title = page.getByRole('heading', {
          name: '星降る夜の約束',
          level: 2,
          exact: true,
        });
        const card = cards.filter({ has: title });
        const detailLink = card.getByRole('link', {
          name: '星降る夜の約束',
          exact: true,
        });
        await expect(card.getByText('募集中', { exact: true })).toBeVisible();
        // 人の欄は GM を出す（「GM」は読み上げ専用の文字）。
        await expect(
          card.getByText('GM しおり', { exact: true }),
        ).toBeVisible();
        await expect(card).toContainText('3〜4時間');
        await expect(card).toContainText('残り1席');
        await expect(detailLink).toHaveAttribute('href', /^\/recruitments\//);
        const boxes = await Promise.all([
          cards.nth(0).boundingBox(),
          cards.nth(1).boundingBox(),
        ]);
        if (!boxes[0] || !boxes[1])
          throw new Error('募集カードが表示されていません');
        expect(Math.abs(boxes[0].x - boxes[1].x)).toBeLessThan(2);
        expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height);
      });
      await test.step('キーワードの適用・解除と合成結果の復元', async () => {
        const panel = page.getByRole('region', {
          name: '絞り込み',
          exact: true,
        });
        const sheet = page.getByRole('dialog', {
          name: '絞り込み',
          exact: true,
        });
        const filters = opensSheet ? sheet : panel;
        const resultCount = page
          .locator('[aria-live="polite"]')
          .and(page.getByText(/^\d+件$/))
          .filter({ visible: true });

        if (opensSheet) {
          await page
            .getByRole('button', { name: '絞り込み', exact: true })
            .filter({ visible: true })
            .click();
        }
        await expect(filters).toBeVisible();
        const keyword = filters.getByRole('searchbox', {
          name: 'キーワード',
          exact: true,
        });
        await keyword.fill('存在しない固有シナリオ');
        await keyword.press('Enter');

        if (opensSheet) {
          await expect(
            sheet.getByRole('button', { name: '0件を表示', exact: true }),
          ).toBeVisible();
        } else {
          await expect(resultCount).toHaveText('0件');
        }
        await filters.getByRole('button', { name: '条件をクリア' }).click();
        if (opensSheet) {
          await sheet
            .getByRole('button', { name: '4件を表示', exact: true })
            .click();
          await expect(sheet).toBeHidden();
        }
        await expect(resultCount).toHaveText('4件');
        await expect(page.getByRole('article')).toHaveCount(4);
        expect(apiRequests).toEqual([]);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(viewport.width + 1);
      });
    },
  );

  test(
    `複数の日程は日付の下に時刻を表示する ${viewport.width}px`,
    {
      tag: [
        '@case:storybook-recruitment-multiple-dates',
        `@variant:dates-${viewport.width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openStory(page, 'pages-recruitments-詳細--multiple-dates');
      const detail = page.getByRole('article');
      const times = detail.getByText('20:00〜23:00', { exact: true });
      await expect(times).toHaveCount(2);
      for (const [index, date] of [
        '11月8日（日）',
        '11月10日（火）',
      ].entries()) {
        const [dateBox, timeBox] = await Promise.all([
          detail.getByText(date, { exact: true }).boundingBox(),
          times.nth(index).boundingBox(),
        ]);
        if (!dateBox || !timeBox) throw new Error('日程が表示されていません');
        expect(timeBox.x).toBe(dateBox.x);
        expect(timeBox.y).toBeGreaterThanOrEqual(dateBox.y + dateBox.height);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(viewport.width);
    },
  );

  test(
    `募集詳細の案内と参加までの流れを画面幅に合わせて表示する ${viewport.width}px`,
    {
      tag: [
        '@case:storybook-recruitment-detail-layout-steps',
        `@variant:layout-${viewport.width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openStory(page, 'pages-recruitments-詳細--default');
      await test.step('募集文・申請カード・目次の配置', async () => {
        const aside = page.getByRole('complementary', {
          name: '募集の案内',
          exact: true,
        });
        const toc = aside.getByRole('navigation', {
          name: '目次',
          exact: true,
        });
        const about = page.getByRole('region', {
          name: '募集文',
          exact: true,
        });
        const aboutHeading = about.getByRole('heading', {
          name: '募集文',
          level: 2,
          exact: true,
        });
        await expect(aboutHeading).toHaveCSS('position', 'absolute');
        await expect(aboutHeading).toHaveCSS('width', '1px');
        await expect(about.getByRole('paragraph')).toHaveCSS(
          'border-width',
          '0px',
        );
        const apply = aside.getByRole('button', {
          name: 'プレイヤーとして申請する',
          exact: true,
        });
        const [summaryBox, asideBox, applyBox, tocBox, aboutBox] =
          await Promise.all([
            page.getByText('開催日', { exact: true }).boundingBox(),
            aside.boundingBox(),
            apply.boundingBox(),
            toc.boundingBox(),
            about.boundingBox(),
          ]);
        if (!summaryBox || !asideBox || !applyBox || !tocBox || !aboutBox) {
          throw new Error('募集詳細の配置を取得できませんでした');
        }
        expect(tocBox.y).toBeGreaterThanOrEqual(applyBox.y + applyBox.height);

        if (opensSheet) {
          await expect(aside).toHaveCSS('position', 'static');
          expect(asideBox.y).toBeGreaterThan(summaryBox.y);
          expect(aboutBox.y).toBeGreaterThanOrEqual(
            asideBox.y + asideBox.height,
          );
        } else {
          await expect(aside).toHaveCSS('position', 'sticky');
          expect(asideBox.width).toBe(380);
          expect(asideBox.x).toBeGreaterThanOrEqual(
            aboutBox.x + aboutBox.width,
          );
        }
        await expect(
          page.getByRole('heading', { name: 'GMメモ', exact: true }),
        ).toHaveCount(0);
      });
      await test.step('参加までの流れの番号・タイトル', async () => {
        const steps = page
          .getByRole('region', { name: '参加までの流れ' })
          .getByRole('listitem');
        await expect(steps).toHaveCount(3);

        for (const [index, title] of [
          '参加を申請',
          'GMが承認',
          'セッションの準備',
        ].entries()) {
          const step = steps.nth(index);
          const [numberBox, titleBox] = await Promise.all([
            step.getByText(String(index + 1), { exact: true }).boundingBox(),
            step.getByText(title, { exact: true }).boundingBox(),
          ]);
          if (!numberBox || !titleBox)
            throw new Error('ステップが表示されていません');
          // 番号の丸の下に、中央をそろえてタイトルを置く
          expect(titleBox.y).toBeGreaterThanOrEqual(
            numberBox.y + numberBox.height,
          );
          expect(
            Math.abs(
              titleBox.x +
                titleBox.width / 2 -
                (numberBox.x + numberBox.width / 2),
            ),
          ).toBeLessThan(2);
        }
      });
    },
  );
}

for (const width of [320, 390, 820, 1920]) {
  test(
    `募集詳細の申請カードからログインを案内する ${width}px`,
    {
      tag: [
        '@case:storybook-recruitment-guest-login',
        `@variant:guest-${width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await openStory(page, 'pages-recruitments-一覧--detail-open');
      if (width === 1920) {
        await expect(
          page.getByRole('heading', { level: 2, name: '募集', exact: true }),
        ).toBeVisible();
      }
      const apply = page
        .getByRole('complementary', { name: '募集の案内', exact: true })
        .getByRole('button', { name: 'プレイヤーとして申請する', exact: true });
      await apply.scrollIntoViewIfNeeded();
      await expect(apply).toBeInViewport({ ratio: 1 });
      await apply.click();
      await expect(
        page.getByRole('dialog', { name: 'ログイン / 新規登録', exact: true }),
      ).toContainText('参加申請にはログインが必要です。');
    },
  );
}

for (const width of [390, 1920]) {
  test(
    `募集詳細の目次が表示幅に応じたスクロール先で動く ${width}px`,
    {
      tag: [
        '@case:storybook-recruitment-detail-toc',
        `@variant:toc-${width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width, height: 440 });
      await openStory(page, 'pages-recruitments-一覧--detail-open');
      const detail = page.getByRole('region', { name: 'セッション詳細' });
      const detailViewport = detail.locator(
        ':scope > div > [data-can-scroll-down]',
      );
      const participants = detail
        .getByRole('navigation', { name: '目次' })
        .getByRole('link', { name: '参加者' });
      await participants.scrollIntoViewIfNeeded();
      const pageTop = await page.evaluate(() => window.scrollY);
      await participants.click();

      // 押した区画が、スクロール余白を残して表示領域の先頭に来る。
      // 見出しには人数が続くので、名前は前方一致で取る。
      const members = detail.getByRole('region', { name: /^参加者/ });
      const offsetFromTop = () =>
        members.evaluate((element, isPane) => {
          const root = isPane
            ? element.closest('[data-can-scroll-down]')
            : null;
          const rootTop = root?.getBoundingClientRect().top ?? 0;
          const margin = Number.parseFloat(
            getComputedStyle(element).scrollMarginTop,
          );
          return element.getBoundingClientRect().top - rootTop - margin;
        }, width === 1920);
      await expect
        .poll(async () => Math.abs(await offsetFromTop()))
        .toBeLessThan(2);

      if (width === 1920) {
        const listViewport = page
          .getByRole('region', { name: 'セッション一覧' })
          .locator(
            '[data-browse-panel="compact"] > div > [data-can-scroll-down]',
          );
        await expect(listViewport).toHaveCSS('overflow-y', 'auto');
        // 広い画面は詳細ペインの中だけが動き、ページは動かない。
        await expect(detailViewport).toHaveCSS('overflow-y', 'auto');
        expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
      } else {
        // 狭い画面はページ全体が動き、詳細ペインは動かない。
        expect(await page.evaluate(() => window.scrollY)).not.toBe(pageTop);
        await expect(detailViewport).toHaveJSProperty('scrollTop', 0);
      }
      await expect(participants).toHaveAttribute('aria-current', 'location');

      const about = detail.getByRole('region', { name: '募集文', exact: true });
      const aboutLink = detail
        .getByRole('navigation', { name: '目次' })
        .getByRole('link', { name: '募集文', exact: true });
      await expect(aboutLink).toHaveAttribute('href', '#recruitment-about');
      await aboutLink.click();
      await expect(about).toBeInViewport();
      await expect(aboutLink).toHaveAttribute('aria-current', 'location');
    },
  );
}

test(
  'ログイン済みの未参加者が申請するとカードが承認待ちに切り替わる',
  {
    tag: [
      '@case:storybook-recruitment-mock-application',
      '@variant:mock-pending',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-詳細--default');
    const aside = page.getByRole('complementary', {
      name: '募集の案内',
      exact: true,
    });
    await aside
      .getByRole('button', { name: 'プレイヤーとして申請する', exact: true })
      .click();
    await expect(
      aside.getByRole('heading', {
        name: '参加申請の承認をお待ちください',
        exact: true,
      }),
    ).toBeFocused();
  },
);

test(
  '取り消しに失敗した確認を閉じて開き直すと、前の失敗の文が残っていない',
  {
    tag: [
      '@case:storybook-recruitment-cancel-failure',
      '@variant:cancel-failure',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-詳細--cancel-failure');
    const open = page
      .getByRole('complementary', { name: '募集の案内', exact: true })
      .getByRole('button', { name: '申請を取り消す', exact: true });
    const dialog = page.getByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
      exact: true,
    });
    await open.click();
    await dialog
      .getByRole('button', { name: '申請を取り消す', exact: true })
      .click();
    await expect(dialog.getByRole('alert')).toHaveText(
      '参加申請を取り消せませんでした',
    );

    await dialog.getByRole('button', { name: '戻る', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await open.click();
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText('参加申請を取り消せませんでした'),
    ).toHaveCount(0);
  },
);

test(
  '募集詳細の GM・シナリオの名前とスマホの「一覧に戻る」が、それぞれの画面へのリンクになっている',
  {
    tag: [
      '@case:storybook-recruitment-intro-links',
      '@variant:intro-links',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-recruitments-詳細--default');
    const detail = page.getByRole('region', {
      name: 'セッション詳細',
      exact: true,
    });
    await expect(
      detail.getByRole('link', { name: /GM太郎/ }).first(),
    ).toHaveAttribute('href', '/users/@GM太郎');
    await expect(
      detail.getByRole('link', { name: 'シナリオ 深淵の呼び声', exact: true }),
    ).toHaveAttribute('href', '/scenarios/01HSCENARIO000000000000001');

    // PC は左の一覧の「一覧に戻る」を使うので、詳細の中のリンクは幅の狭い画面だけに出る
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      detail.getByRole('link', { name: '一覧に戻る', exact: true }),
    ).toHaveAttribute('href', '/recruitments');
  },
);

test(
  '管理者詳細の編集と秘密セクションを維持する',
  {
    tag: [
      '@case:storybook-recruitment-manager-edit',
      '@variant:manager-edit-cancel',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-詳細--default');
    await expect(
      page.getByRole('heading', { name: 'GMメモ', exact: true }),
    ).toBeVisible();
    const originalName = '深淵の呼び声 - 第1回セッション';
    const basicInfo = page.getByRole('region', {
      name: '基本情報',
      exact: true,
    });
    const edit = basicInfo.getByRole('button', {
      name: '基本情報を編集',
      exact: true,
    });
    const sessionName = basicInfo.getByRole('textbox', {
      name: /セッション名/,
    });

    await edit.click();
    await expect(sessionName).toBeVisible();
    await sessionName.fill('保存前のセッション名');
    await basicInfo
      .getByRole('button', { name: 'キャンセル', exact: true })
      .click();

    await expect(sessionName).toBeHidden();
    await expect(edit).toBeVisible();
    await expect(
      page.getByRole('heading', { name: originalName, level: 1, exact: true }),
    ).toBeVisible();

    await edit.click();
    await expect(sessionName).toHaveValue(originalName);
  },
);
