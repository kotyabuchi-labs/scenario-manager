import { expect, test } from '@playwright/test';

import { pauseMockActions } from './pauseMockActions';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const selectedId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const starryId = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
const harborId = '01ARZ3NDEKTSV4RRFFQ69G5FAX';
const libraryId = '01ARZ3NDEKTSV4RRFFQ69G5FAY';
const atelierId = '01ARZ3NDEKTSV4RRFFQ69G5FAZ';

const openStory = async (
  page: Page,
  name: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`pages-sessions-一覧--${name}`)}&viewMode=story`,
  );
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

/** 予定のセクション（見出しのボタンで開閉する）。 */
const section = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true });

/** カレンダー表示の月の表（見出しが「YYYY年M月」）。左の列の小さなカレンダーとは名前で分ける。 */
const monthCalendar = (page: Page) =>
  page.getByRole('region', { name: /^\d{4}年\d{1,2}月$/ });

const linkTo = (scope: Locator | Page, path: string) =>
  scope.locator(`a[href^="${path}"]`).filter({ visible: true });

const pathOf = async (link: Locator) =>
  new URL((await link.getAttribute('href')) ?? '', 'http://localhost');

/** 左の列（またはスマホの絞り込みシート）の表示の切り替え・履歴・次の開催・小さなカレンダーを確かめる。 */
const checkSidePanel = async (scope: Locator) => {
  await test.step('表示の切り替えで「募集中」を選べる', async () => {
    const groups = scope.getByRole('radiogroup', { name: '表示の切り替え' });
    await groups.locator('label').filter({ hasText: '募集中' }).click();
    await expect(groups.getByRole('radio', { name: /募集中/ })).toBeChecked();
  });

  await test.step('過去のセッションへのリンクと、次の開催のリンクがある', async () => {
    await expect(
      scope.getByRole('link', { name: '過去のセッション', exact: true }),
    ).toHaveAttribute('href', '/sessions/history');
    const next = scope.getByRole('link', {
      name: '深淵の呼び声 - 第1回セッション',
      exact: true,
    });
    expect((await pathOf(next)).pathname).toBe(`/sessions/${selectedId}`);
  });

  await test.step('小さなカレンダーの月を送り、日付はセッション一覧へのリンク', async () => {
    const mini = scope.getByRole('region', { name: 'セッションカレンダー' });
    await mini.getByRole('button', { name: '次の月' }).click();
    await expect(mini.getByRole('heading', { level: 2 })).toHaveText(
      '2026年12月',
    );
    await mini.getByRole('button', { name: '前の月' }).click();
    await expect(mini.getByRole('heading', { level: 2 })).toHaveText(
      '2026年11月',
    );
    const day = mini.getByRole('link', { name: /11月3日 セッションあり/ });
    // Storybook の next/link は UrlObject の search を href に出さないので、行き先のパスだけを確かめる
    expect((await pathOf(day)).pathname).toBe('/sessions');
  });
};

test(
  'セッション一覧で左の列・予定のセクション・並び替え・表示形式を操作できる',
  {
    tag: [
      '@case:storybook-sessions-browse-list',
      '@variant:default-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'default');
    const scheduled = section(page, '参加予定');
    const unscheduled = section(page, '日程調整・募集中');

    await test.step('カードのタイトルは詳細へのリンク', async () => {
      await expect(linkTo(scheduled, `/sessions/${starryId}`)).toHaveCount(1);
      await expect(linkTo(unscheduled, `/sessions/${libraryId}`)).toHaveCount(
        1,
      );
    });

    await test.step('カードのタイトル以外の、日付・人数・行動の案内を押しても詳細へのリンクになる', async () => {
      const card = unscheduled
        .getByRole('article')
        .filter({ has: linkTo(page, `/sessions/${libraryId}`) });
      for (const part of [
        card.getByText('未定', { exact: true }),
        card.getByText('1 / 5人'),
        card.getByText('申請を確認', { exact: true }),
      ]) {
        // Story の中では画面を移れないので、押したリンクの行き先を読む
        const pressed = page.evaluate(
          () =>
            new Promise<string | undefined>((resolve) =>
              window.addEventListener(
                'click',
                (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const { target } = event;
                  resolve(
                    target instanceof Element
                      ? target.closest('a')?.pathname
                      : undefined,
                  );
                },
                { capture: true, once: true },
              ),
            ),
        );
        const box = await part.boundingBox();
        if (!box) throw new Error('カードの中の表示がありません');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        expect(await pressed).toBe(`/sessions/${libraryId}`);
      }
    });

    await test.step('参加予定の「もっと見る」で続きを読み込む', async () => {
      await expect(linkTo(scheduled, `/sessions/${harborId}`)).toHaveCount(0);
      await scheduled.getByRole('button', { name: 'もっと見る' }).click();
      await expect(linkTo(scheduled, `/sessions/${harborId}`)).toHaveCount(1);
    });

    await test.step('セクションの見出しを押すと閉じ、もう一度押すと開く', async () => {
      for (const [title, target] of [
        ['参加予定', scheduled],
        ['日程調整・募集中', unscheduled],
      ] as const) {
        const toggle = target.getByRole('button', { name: title });
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(target.getByRole('link')).toHaveCount(0);
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(target.getByRole('link').first()).toBeVisible();
      }
    });

    await test.step('並び替えを登録日順に変えると、セクションの補足が変わる', async () => {
      const sort = page.getByRole('combobox', {
        name: '各グループ内の並び替え',
      });
      await sort.click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: '登録日順' })
        .click();
      await expect(sort).toContainText('登録日順');
      await expect(scheduled.getByText('登録日順')).toBeVisible();
    });

    await checkSidePanel(
      page.getByRole('region', { name: '表示の切り替え', exact: true }),
    );

    await test.step('「募集中」を選ぶと、参加予定のセクションが消える', async () => {
      await expect(scheduled).toHaveCount(0);
      await expect(unscheduled).toBeVisible();
    });

    await test.step('表示形式をカレンダーに切り替えると月の表が出る', async () => {
      await page
        .getByRole('radiogroup', { name: 'セッションの表示形式' })
        .getByRole('radio', { name: 'カレンダー表示' })
        .click();
      await expect(monthCalendar(page)).toBeVisible();
    });
  },
);

test(
  'カレンダー表示で重ねる切り替え・月の送り・日と月の一覧のリンクを操作できる',
  {
    tag: [
      '@case:storybook-sessions-browse-calendar',
      '@variant:calendar-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'calendar');
    const calendar = monthCalendar(page);
    const monthSessions = page.getByRole('complementary', {
      name: 'この月のセッション',
    });

    await test.step('日の欄と「この月のセッション」の行は詳細へのリンク', async () => {
      await expect(linkTo(calendar, `/sessions/${starryId}?`)).toHaveCount(1);
      await expect(
        linkTo(section(page, '参加予定'), `/sessions/${harborId}?`),
      ).toHaveCount(1);
      await expect(
        linkTo(
          monthSessions.getByRole('region', { name: '日程調整・募集中' }),
          `/sessions/${atelierId}?`,
        ),
      ).toHaveCount(1);
    });

    await test.step('出したスケジュールを重ねると、日の欄に出したスケジュールが出る', async () => {
      const toggle = calendar.getByRole('switch', {
        name: '出したスケジュールを重ねる',
      });
      await expect(
        calendar.getByText(/^22:00〜.*忘れられた図書館/),
      ).toHaveCount(0);
      await toggle.focus();
      await page.keyboard.press('Space');
      await expect(toggle).toBeChecked();
      await expect(
        calendar
          .getByText(/忘れられた図書館/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    });

    await test.step('月を送ると見出しが変わり、戻せる', async () => {
      await calendar.getByRole('button', { name: '次の月' }).click();
      await expect(
        page.getByRole('region', { name: '2026年12月', exact: true }),
      ).toBeVisible();
      await monthCalendar(page).getByRole('button', { name: '前の月' }).click();
      await expect(
        linkTo(monthCalendar(page), `/sessions/${starryId}?`),
      ).toHaveCount(1);
    });
  },
);

test(
  'スマホのカレンダー表示で、日ごとの一覧の項目は詳細へのリンク',
  {
    tag: [
      '@case:storybook-sessions-browse-agenda',
      '@variant:calendar-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'mobile-calendar', mobile);
    const entry = linkTo(monthCalendar(page), `/sessions/${starryId}?`);
    await expect(entry).toHaveCount(1);
    await expect(entry).toBeVisible();

    await test.step('7列のマスの代わりに、日程か出したスケジュールがある日だけが日付の順に並ぶ', async () => {
      const calendar = monthCalendar(page);
      const days = calendar.getByRole('list', { name: '日ごとの予定' });
      await calendar
        .getByRole('switch', { name: '出したスケジュールを重ねる' })
        .press('Space');
      await expect(calendar.getByRole('table')).toHaveCount(0);
      await expect
        .poll(() =>
          days
            .locator(':scope > li > time')
            .evaluateAll((dates) =>
              dates.map((date) => date.getAttribute('datetime')),
            ),
        )
        .toEqual([
          '2026-11-01',
          '2026-11-03',
          '2026-11-08',
          '2026-11-14',
          '2026-11-15',
        ]);
    });

    await test.step('「この月のセッション」には「日程調整・募集中」の組だけが出る', async () => {
      const monthSessions = page.getByRole('complementary', {
        name: 'この月のセッション',
      });
      await expect(monthSessions.getByRole('region')).toHaveCount(1);
      await expect(
        monthSessions.getByRole('region', { name: '日程調整・募集中' }),
      ).toBeVisible();
    });

    await test.step('幅 767px まではスマホの形で、768px からは7列のマスと「参加予定」の組が出る', async () => {
      const calendar = monthCalendar(page);
      const days = calendar.getByRole('list', { name: '日ごとの予定' });
      const table = calendar.getByRole('table');
      const scheduled = page
        .getByRole('complementary', { name: 'この月のセッション' })
        .getByRole('region', { name: '参加予定' });

      await page.setViewportSize({ width: 767, height: 844 });
      await expect(days).toBeVisible();
      await expect(table).toHaveCount(0);
      await expect(scheduled).toHaveCount(0);

      await page.setViewportSize({ width: 768, height: 844 });
      await expect(table).toBeVisible();
      await expect(table.getByRole('columnheader')).toHaveCount(7);
      await expect(days).toHaveCount(0);
      await expect(scheduled).toBeVisible();
    });
  },
);

test(
  'スマホの絞り込みシートを開閉し、中で表示の切り替え・履歴・次の開催・小さなカレンダーを操作できる',
  {
    tag: [
      '@case:storybook-sessions-browse-filter-sheet',
      '@variant:default-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'mobile', mobile);
    const open = page.getByRole('button', { name: /^絞り込み/ });
    const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });

    await test.step('開いて Esc で閉じると、ボタンの状態が戻る', async () => {
      await open.click();
      // 開いている間は背後が隠れる。Esc で閉じると、シート側の開閉の通知でボタンの状態が戻る
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(open).toHaveAttribute('aria-expanded', 'false');
    });

    await open.click();
    await expect(sheet).toBeVisible();
    await checkSidePanel(sheet);

    await test.step('下のボタンは選んだ組の件数を出し、押すと閉じて一覧に反映されている', async () => {
      await sheet.getByRole('button', { name: '1件を表示' }).click();
      await expect(sheet).toBeHidden();
      await expect(section(page, '参加予定')).toHaveCount(0);
      await expect(open).toContainText('1');
    });
  },
);

test(
  '参加予定が空のときは公開卓を探すリンクと作成のリンクを出す',
  {
    tag: [
      '@case:storybook-sessions-browse-empty',
      '@variant:empty-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'empty');
    await expect(
      section(page, '参加予定').getByRole('link', { name: '公開卓を探す' }),
    ).toHaveAttribute('href', '/recruitments');
    await expect(
      section(page, '参加予定').getByRole('link', {
        name: 'セッションを作成する',
      }),
    ).toHaveAttribute('href', '/sessions/new');
  },
);

test(
  '一覧の取得に失敗したセクションは再試行で取り直し、日程未定の組も続きを読み込める',
  {
    tag: [
      '@case:storybook-sessions-browse-retry',
      '@variant:retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'retry-after-failure');
    for (const [title, id] of [
      ['参加予定', starryId],
      ['日程調整・募集中', libraryId],
    ] as const) {
      await test.step(`${title}を再試行すると一覧が出る`, async () => {
        const target = section(page, title);
        await expect(target.getByRole('alert')).toBeVisible();
        await target.getByRole('button', { name: '再試行' }).click();
        await expect(target.getByRole('alert')).toHaveCount(0);
        await expect(linkTo(target, `/sessions/${id}`)).toHaveCount(1);
      });
    }

    await test.step('日程調整・募集中の「もっと見る」で続きを読み込む', async () => {
      const target = section(page, '日程調整・募集中');
      await expect(linkTo(target, `/sessions/${atelierId}`)).toHaveCount(0);
      await target.getByRole('button', { name: 'もっと見る' }).click();
      await expect(linkTo(target, `/sessions/${atelierId}`)).toHaveCount(1);
    });
  },
);

test(
  'カレンダー表示で取得に失敗した月・出したスケジュール・日程未定の組を、それぞれの再試行で取り直せる',
  {
    tag: [
      '@case:storybook-sessions-browse-calendar-retry',
      '@variant:calendar-retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'calendar-retry-after-failure');
    const calendar = monthCalendar(page);
    const monthSessions = page.getByRole('complementary', {
      name: 'この月のセッション',
    });
    const scheduled = monthSessions.getByRole('region', { name: '参加予定' });
    const unscheduled = monthSessions.getByRole('region', {
      name: '日程調整・募集中',
    });
    const calendarAlert = calendar
      .getByRole('alert')
      .filter({ hasText: 'カレンダーを取得できませんでした' });

    await test.step('「この月のセッション」の再試行で取り直す（もう一度失敗する）', async () => {
      await expect(calendarAlert).toBeVisible();
      await pauseMockActions(page);
      await scheduled.getByRole('button', { name: '再試行' }).click();
      // 取得の状態は setTimeout(0) を挟んで画面に届く。モックの待ち（0.8 秒）が終わらない分だけ時計を進める
      await page.clock.runFor(100);
      // 取り直している間は失敗の表示を残してボタンを「再取得中...」にし、2回目の失敗で「再試行」に戻る
      await expect(
        calendarAlert.getByRole('button', { name: /再取得中/ }),
      ).toBeVisible();
      await page.clock.resume();
      await expect(
        calendarAlert.getByRole('button', { name: '再試行' }),
      ).toBeVisible();
    });

    await test.step('月の表の再試行で取り直すと、日の欄と月の一覧に出る', async () => {
      await calendarAlert.getByRole('button', { name: '再試行' }).click();
      await expect(calendarAlert).toHaveCount(0);
      await expect(linkTo(calendar, `/sessions/${starryId}?`)).toHaveCount(1);
      await expect(linkTo(scheduled, `/sessions/${starryId}?`)).toHaveCount(1);
    });

    await test.step('出したスケジュールの再試行で取り直すと、日の欄に重なる', async () => {
      const alert = calendar
        .getByRole('alert')
        .filter({ hasText: '出したスケジュールを取得できませんでした' });
      await alert.getByRole('button', { name: '再試行' }).click();
      await expect(alert).toHaveCount(0);
      await expect(
        calendar
          .getByText(/忘れられた図書館/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    });

    await test.step('日程未定の組を再試行し、「もっと見る」で続きを読み込む', async () => {
      await unscheduled.getByRole('button', { name: '再試行' }).click();
      await expect(linkTo(unscheduled, `/sessions/${libraryId}?`)).toHaveCount(
        1,
      );
      await unscheduled.getByRole('button', { name: 'もっと見る' }).click();
      await expect(linkTo(unscheduled, `/sessions/${atelierId}?`)).toHaveCount(
        1,
      );
    });
  },
);

test(
  '詳細を開いた縮めた一覧で、取得の失敗を再試行し、続きの読み込み・表示の切り替えができる',
  {
    tag: [
      '@case:storybook-sessions-browse-compact-retry',
      '@variant:detail-open-retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'detail-open-retry-after-failure');
    const compact = page.getByRole('navigation', {
      name: 'セッション',
      exact: true,
    });

    for (const [title, first, next] of [
      ['参加予定', starryId, harborId],
      ['日程調整・募集中', libraryId, atelierId],
    ] as const) {
      await test.step(`${title}を再試行して、続きを読み込む`, async () => {
        const group = compact.getByRole('region', { name: title });
        await group.getByRole('button', { name: '再試行' }).click();
        await expect(group.getByRole('alert')).toHaveCount(0);
        await expect(linkTo(group, `/sessions/${first}`)).toHaveCount(1);
        await expect(linkTo(group, `/sessions/${next}`)).toHaveCount(0);
        await group.getByRole('button', { name: 'もっと見る' }).click();
        await expect(linkTo(group, `/sessions/${next}`)).toHaveCount(1);
      });
    }

    await test.step('表示の切り替えで「参加予定」を選ぶと、日程未定の組が消える', async () => {
      const select = compact.getByRole('combobox', { name: '表示の切り替え' });
      await select.click();
      await page
        .locator('[data-scope="select"][data-part="item"]')
        .filter({ hasText: '参加予定' })
        .click();
      await expect(select).toContainText('参加予定');
      await expect(
        compact.getByRole('region', { name: '日程調整・募集中' }),
      ).toHaveCount(0);
    });
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
