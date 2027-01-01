import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const smartphone = { width: 390, height: 844 };

const TITLE = '残り席の数を目立たせたい';
const DESCRIPTION = '空きのある募集を見落とします。';
const GUIDE_TEXT = 'フィードバックに添える要素を';

const getDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'フィードバックを送る', exact: true });
const getGuide = (page: Page) =>
  page.getByRole('region', { name: '要素の選択', exact: true });
const getHighlight = (page: Page) => page.getByTestId('element-highlight');
const getSelected = (page: Page) =>
  getDialog(page).getByRole('region', { name: '選んだ要素', exact: true });
const getStartButton = (page: Page) =>
  getDialog(page).getByRole('button', {
    name: '画面の要素を選ぶ',
    exact: true,
  });

// 画面の写真の文字にだけ、LCD 向けの色の縁が付く環境がある（CI の Ubuntu）。
// canvas で作る画像には付かず、比べると違う画素になるので、縁を付けずに描かせる。
test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

const openStory = async (
  page: Page,
  viewport: { width: number; height: number },
  id = 'blocks-feedbackmodal--pick-element',
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

/** 種類・題名・詳細・スクリーンショットを書きかけにする */
const fillDraft = async (page: Page) => {
  const dialog = getDialog(page);
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.getByText('画面・操作性', { exact: true }).click();
  await dialog.getByRole('textbox', { name: /^タイトル/ }).fill(TITLE);
  await dialog.getByRole('textbox', { name: /^詳細/ }).fill(DESCRIPTION);
  const screenshot = await page.request.get('/storybook/scenario-umibe.jpg');
  await dialog.locator('input[type="file"]').setInputFiles({
    name: '募集一覧.jpg',
    mimeType: 'image/jpeg',
    buffer: await screenshot.body(),
  });
  await expect(
    dialog.getByRole('img', { name: '添付するスクリーンショット' }),
  ).toBeVisible();
};

const expectDraftKept = async (page: Page) => {
  const dialog = getDialog(page);
  await expect(
    dialog.getByRole('radio', { name: '画面・操作性', exact: true }),
  ).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toHaveValue(
    TITLE,
  );
  await expect(dialog.getByRole('textbox', { name: /^詳細/ })).toHaveValue(
    DESCRIPTION,
  );
  await expect(
    dialog.getByRole('img', { name: '添付するスクリーンショット' }),
  ).toBeVisible();
};

/** 画面のどこからでも開けるメニューから、フィードバックのダイアログを開く */
const openDialogFromMenu = async (page: Page) => {
  await page
    .getByRole('button', { name: 'メニューを開く' })
    .click({ timeout: 30_000 });
  await page
    .getByRole('region', { name: 'クイック操作' })
    .getByRole('button', { name: 'フィードバック', exact: true })
    .click();
};

const startPicking = async (page: Page) => {
  await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
  await getStartButton(page).click();
  await expect(getGuide(page)).toBeVisible();
  await expect(getDialog(page)).toBeHidden();
};

/** 枠が要素をちょうど囲んでいるか */
const expectHighlighted = async (page: Page, element: Locator) => {
  await expect(async () => {
    const frame = await getHighlight(page).boundingBox();
    const target = await element.boundingBox();
    if (frame === null || target === null) throw new Error('枠がありません');
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(frame[key] - target[key])).toBeLessThanOrEqual(1);
    }
  }).toPass({ timeout: 5000 });
};

test(
  '「画面の要素を選ぶ」で元の画面と案内が出て、キャンセルか Esc で書きかけのままダイアログに戻る',
  {
    tag: [
      '@case:storybook-feedback-element-start-cancel',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await fillDraft(page);

    for (const cancel of ['ボタン', 'Esc'] as const) {
      await test.step(`始めると元の画面と案内が見え、${cancel}で戻る`, async () => {
        await startPicking(page);
        await expect(
          page.getByRole('heading', { name: '募集', exact: true }),
        ).toBeVisible();
        const guide = getGuide(page);
        await expect(guide.getByRole('status')).toContainText(GUIDE_TEXT);
        const cancelButton = guide.getByRole('button', {
          name: 'キャンセル',
          exact: true,
        });
        await expect(cancelButton).toBeFocused();

        if (cancel === 'ボタン') await cancelButton.click();
        else await page.keyboard.press('Escape');

        await expect(getDialog(page)).toBeVisible();
        await expect(guide).toBeHidden();
        await expect(getSelected(page)).toBeHidden();
        await expectDraftKept(page);
        await expect(getStartButton(page)).toBeFocused();
      });
    }
  },
);

test(
  'マウスを重ねた要素に枠と文言か種類が出て、スクロールしても枠が要素に付いていく',
  {
    tag: [
      '@case:storybook-feedback-element-hover',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await startPicking(page);

    await test.step('文言のある要素には文言が出る', async () => {
      const heading = page.getByRole('heading', { name: '募集', exact: true });
      await heading.hover();
      await expectHighlighted(page, heading);
      await expect(getHighlight(page)).toHaveText('募集');
    });

    await test.step('文言の無い要素には種類が出る', async () => {
      const empty = page.getByTestId('empty-area');
      await empty.hover();
      await expectHighlighted(page, empty);
      await expect(getHighlight(page)).toHaveText('まとまり');
    });

    await test.step('内側の領域をスクロールすると、枠が要素に付いていく', async () => {
      const list = page.getByRole('region', {
        name: '募集の一覧',
        exact: true,
      });
      const row = list.getByText('募集 3', { exact: true });
      await row.hover();
      await expectHighlighted(page, row);
      await list.evaluate((area) => area.scrollBy(0, 30));
      await expectHighlighted(page, row);
    });

    await test.step('案内に重ねると枠が消える', async () => {
      await getGuide(page).getByRole('status').hover();
      await expect(getHighlight(page)).toBeHidden();
    });
  },
);

test(
  '要素をクリックすると選ばれ、画面の移動もボタンの操作も起きずに書きかけのダイアログへ戻る',
  {
    tag: [
      '@case:storybook-feedback-element-click',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await fillDraft(page);
    const url = page.url();
    const targets = [
      {
        name: 'ボタンの中のアイコン',
        locate: () => page.getByTestId('apply-icon'),
        label: '参加を申し込む',
        kind: 'ボタン',
      },
      {
        name: 'リンクの中の文字',
        locate: () => page.getByTestId('detail-text'),
        label: '募集の詳細を見る',
        kind: 'リンク',
      },
      {
        name: '押せないボタン',
        locate: () => page.getByRole('button', { name: '締め切りました' }),
        label: '締め切りました',
        kind: 'ボタン',
      },
    ];

    for (const { name, locate, label, kind } of targets) {
      await test.step(`${name}をクリックする`, async () => {
        await startPicking(page);
        // 選んでいる間は押せない部品にイベントが当たらないので、位置を指定して押す
        const box = await locate().boundingBox();
        if (box === null) throw new Error(`${name}が見えません`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

        const selected = getSelected(page);
        await expect(selected).toBeVisible();
        await expect(selected.getByText(label, { exact: true })).toBeVisible();
        await expect(selected.getByText(kind, { exact: true })).toBeVisible();
        await expectDraftKept(page);
        expect(page.url()).toBe(url);
        await expect(page.getByText('申し込みの回数: 0')).toHaveCount(1);
        await expect(
          selected.getByRole('button', { name: '選んだ要素を外す' }),
        ).toBeFocused();
        await selected
          .getByRole('button', { name: '選んだ要素を外す' })
          .click();
        await expect(getStartButton(page)).toBeFocused();
      });
    }
  },
);

test(
  'キーボードだけで、Tab で移った要素に枠が付き、Enter でその要素が選ばれる',
  {
    tag: [
      '@case:storybook-feedback-element-keyboard',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop);
    await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
    await getStartButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(getGuide(page)).toBeVisible();
    await expect(getDialog(page)).toBeHidden();
    await expect(
      getGuide(page).getByRole('button', { name: 'キャンセル', exact: true }),
    ).toBeFocused();

    // やめたときは入口のボタンに戻り、そこからもう一度始められる
    await page.keyboard.press('Escape');
    await expect(getDialog(page)).toBeVisible();
    await expect(getStartButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(getDialog(page)).toBeHidden();
    await expect(
      getGuide(page).getByRole('button', { name: 'キャンセル', exact: true }),
    ).toBeFocused();

    const apply = page.getByRole('button', { name: '参加を申し込む' });
    await page.keyboard.press('Tab');
    await expect(apply).toBeFocused();
    await expectHighlighted(page, apply);
    const link = page.getByRole('link', { name: '募集の詳細を見る' });
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expectHighlighted(page, link);

    await page.keyboard.press('Enter');
    const selected = getSelected(page);
    await expect(selected).toBeVisible();
    await expect(selected.getByText('募集の詳細を見る')).toBeVisible();
    const remove = selected.getByRole('button', { name: '選んだ要素を外す' });
    await expect(remove).toBeFocused();
    await expect(remove).toHaveAccessibleDescription('募集の詳細を見る リンク');
  },
);

/** 見た目を収める枠（画像の親） */
const getPreviewFrame = (page: Page) =>
  getSelected(page)
    .getByRole('img', { name: '選んだ要素とその周りの見た目' })
    .locator('..');

/** 選んだ要素の画像を読み込んで、大きさと画素を返す */
const readPreview = async (page: Page) => {
  const image = getSelected(page).getByRole('img', {
    name: '選んだ要素とその周りの見た目',
  });
  // 初回は、描くライブラリの読み込みと、画像・フォントの取得を待つ
  await expect(image).toBeVisible({ timeout: 15_000 });
  return image.evaluate(async (node: HTMLImageElement) => {
    await node.decode();
    const { naturalWidth: width, naturalHeight: height } = node;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('画素を読めません');
    context.drawImage(node, 0, 0);
    const pixels = Array.from(context.getImageData(0, 0, width, height).data);
    return { width, height, pixels };
  });
};

/** 画面での要素の色を、画素と比べられる値で返す */
const readColor = (target: Locator, property: 'color' | 'backgroundColor') =>
  target.evaluate((node, name) => {
    const context = document.createElement('canvas').getContext('2d');
    if (context === null) throw new Error('色を読めません');
    context.fillStyle = getComputedStyle(node)[name];
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  }, property);

/** 圧縮で少し変わる分を許して、その位置の画素が同じ色かを見る */
const isSameColor = (pixels: number[], at: number, color: number[]) =>
  color.every(
    (value, index) => Math.abs((pixels[at + index] ?? 0) - value) < 12,
  );

const hasColor = (pixels: number[], color: number[]) =>
  pixels.some((_, at) => at % 4 === 0 && isSameColor(pixels, at, color));

/** 要素の左上から少し入ったところ（余白）を押して、その要素を選ぶ */
const pickAt = async (page: Page, target: Locator) => {
  await startPicking(page);
  await target.click({ position: { x: 6, y: 20 }, force: true });
  await expect(getSelected(page)).toBeVisible();
};

const removeElement = async (page: Page) => {
  await getSelected(page)
    .getByRole('button', { name: '選んだ要素を外す' })
    .click();
  await expect(getSelected(page)).toBeHidden();
};

/** 破線のオレンジ。アプリの緑や絵の色と、色の差で見分ける */
const isMarkerColor = (pixels: number[], at: number) => {
  const [red = 0, green = 0, blue = 0] = pixels.slice(at, at + 3);
  return red > 200 && red - blue > 150 && red - green > 70;
};

/** 破線がある範囲（画像の左上からの px） */
const findMarkedBox = ({
  width,
  pixels,
}: Awaited<ReturnType<typeof readPreview>>) => {
  const points: { x: number; y: number }[] = [];
  for (let at = 0; at < pixels.length; at += 4) {
    if (!isMarkerColor(pixels, at)) continue;
    const index = at / 4;
    points.push({ x: index % width, y: Math.floor(index / width) });
  }
  if (points.length === 0) throw new Error('破線がありません');
  // 1回の比較で済むよう、左右と上下の端だけを求める
  return points.reduce(
    (box, { x, y }) => ({
      left: Math.min(box.left, x),
      top: Math.min(box.top, y),
      right: Math.max(box.right, x),
      bottom: Math.max(box.bottom, y),
    }),
    { left: width, top: Number.POSITIVE_INFINITY, right: 0, bottom: 0 },
  );
};

/** 破線が、画像の中の要素（左上からの位置）のすぐ外側を囲んでいるか */
const expectMarked = (
  preview: Awaited<ReturnType<typeof readPreview>>,
  element: { x: number; y: number; width: number; height: number },
) => {
  const marked = findMarkedBox(preview);
  const distances = [
    element.x - marked.left,
    element.y - marked.top,
    marked.right - (element.x + element.width),
    marked.bottom - (element.y + element.height),
  ];
  for (const distance of distances) {
    expect(distance).toBeGreaterThan(0);
    expect(distance).toBeLessThan(20);
  }
};

const getBox = async (target: Locator) => {
  const box = await target.boundingBox();
  if (box === null) throw new Error('要素が見えません');
  return box;
};

test(
  '選んだ要素と周りの画面が破線つきの画像で出て、文言と種類が添えられ、長い文言は80文字までが出る',
  {
    tag: [
      '@case:storybook-feedback-element-selected',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 要素を何度も選び直し、そのたびに画像ができるのを待つ
    test.setTimeout(120_000);
    await openStory(page, desktop);
    const selected = getSelected(page);

    await test.step('小さいボタンを選ぶと、720×320pxの周りの画面と、ボタンを囲む破線が出る', async () => {
      const apply = page.getByRole('button', { name: '参加を申し込む' });
      const title = page.getByRole('heading', { name: '募集', exact: true });
      const disclosure = getDialog(page)
        .getByRole('listitem')
        .filter({ hasText: '運営だけに公開' });
      await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
      await expect(disclosure).toContainText('選んだ要素と周りの画面');
      await startPicking(page);
      const box = await getBox(apply);
      const color = await readColor(apply, 'backgroundColor');
      const titleColor = await readColor(title, 'color');
      const fontRequests: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('.woff2')) fontRequests.push(request.url());
      });
      await apply.click();

      await expect(getStartButton(page)).toBeHidden();
      await expect(selected.getByText('参加を申し込む')).toBeVisible();
      await expect(selected.getByText('ボタン', { exact: true })).toBeVisible();
      await expect(
        selected.getByRole('button', { name: '選んだ要素を外す' }),
      ).toBeVisible();

      const preview = await readPreview(page);
      const { width, height, pixels } = preview;
      expect([width, height]).toEqual([720, 320]);
      // 画面の端にぶつからない向きでは、要素が真ん中に来る
      const x = Math.max(0, box.x + box.width / 2 - width / 2);
      const y = Math.max(0, box.y + box.height / 2 - height / 2);
      const inImage = { ...box, x: box.x - x, y: box.y - y };
      const at =
        (Math.round(inImage.y + 4) * width +
          Math.round(inImage.x + box.width / 2)) *
        4;
      expect(isSameColor(pixels, at, color)).toBe(true);
      expectMarked(preview, inImage);
      // 白い文字と、周りの文字も描けている
      expect(hasColor(pixels, [255, 255, 255, 255])).toBe(true);
      expect(hasColor(pixels, titleColor)).toBe(true);
      // 本文のフォントは124個に分かれている。文字の分だけを取りに行く
      expect(fontRequests.length).toBeGreaterThan(0);
      expect(fontRequests.length).toBeLessThan(40);

      // 外すボタンは、画像の枠の右上の角に重なる
      const remove = await getBox(
        selected.getByRole('button', { name: '選んだ要素を外す' }),
      );
      const frame = await getBox(getPreviewFrame(page));
      expect(remove.x).toBeLessThan(frame.x + frame.width);
      expect(remove.x + remove.width).toBeGreaterThan(frame.x + frame.width);
      expect(remove.y).toBeLessThan(frame.y);
      expect(remove.y + remove.height).toBeGreaterThan(frame.y);
      await removeElement(page);
    });

    await test.step('スクロールした欄は、見えていた位置のまま出る', async () => {
      const list = page.getByRole('region', { name: '募集の一覧' });
      await pickAt(page, list);
      const top = await readPreview(page);
      await removeElement(page);
      await startPicking(page);
      await list.evaluate((node) => {
        node.scrollTop = 150;
      });
      await list.click({ position: { x: 6, y: 20 }, force: true });
      const scrolled = await readPreview(page);
      expect([scrolled.width, scrolled.height]).toEqual([
        top.width,
        top.height,
      ]);
      expect(scrolled.pixels.join() === top.pixels.join()).toBe(false);
      await removeElement(page);
    });

    await test.step('80文字を超える文言は、先頭の80文字までが出る', async () => {
      const text = page.getByText('海辺の町で起きた小さな事件を');
      const full = (await text.textContent()) ?? '';
      expect(full.length).toBeGreaterThan(80);
      await startPicking(page);
      await text.click();
      await expect(
        selected.getByText(full.slice(0, 80), { exact: true }),
      ).toBeVisible();
      await removeElement(page);
    });
  },
);

test(
  '画面に収まらない要素を選んでも、見えている部分だけが、枠に収まる大きさの画像で出る',
  {
    tag: [
      '@case:storybook-feedback-element-large',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const small = { width: 1000, height: 500 };
    await openStory(page, small);
    await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
    // ダイアログを開いている間は、裏の画面が読み上げの対象から外れる
    const main = page.getByRole('main', { includeHidden: true });
    expect((await getBox(main)).height).toBeGreaterThan(small.height);
    await pickAt(page, main);

    const preview = await readPreview(page);
    expect([preview.width, preview.height]).toEqual([
      small.width,
      small.height,
    ]);
    // 下の端まで続く要素でも、破線が画像の中で閉じている
    const marked = findMarkedBox(preview);
    expect(marked.bottom).toBeGreaterThan(small.height - 20);
    expect(marked.bottom).toBeLessThan(small.height);

    const image = await getBox(
      getSelected(page).getByRole('img', {
        name: '選んだ要素とその周りの見た目',
      }),
    );
    const frame = await getBox(getPreviewFrame(page));
    expect(image.x).toBeGreaterThanOrEqual(frame.x);
    expect(image.y).toBeGreaterThanOrEqual(frame.y);
    expect(image.x + image.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(image.y + image.height).toBeLessThanOrEqual(frame.y + frame.height);
    expect(image.width / image.height).toBeCloseTo(2, 1);
  },
);

/** 圧縮で変わる分より大きく、明るい面どうしの差より小さい色の差 */
const COLOR_GAP = 10;

/** 同じ大きさの2枚の画像の、範囲の中で、色が目に見えて違う画素の割合 */
const countDifference = (
  a: { width: number; pixels: number[] },
  b: { width: number; pixels: number[] },
  area: { x: number; y: number; width: number; height: number },
) => {
  expect(a.pixels).toHaveLength(b.pixels.length);
  let different = 0;
  let total = 0;
  for (let y = Math.ceil(area.y); y < area.y + area.height; y += 1) {
    for (let x = Math.ceil(area.x); x < area.x + area.width; x += 1) {
      const at = (y * a.width + x) * 4;
      const isDifferent = [0, 1, 2].some(
        (index) =>
          Math.abs((a.pixels[at + index] ?? 0) - (b.pixels[at + index] ?? 0)) >
          COLOR_GAP,
      );
      total += 1;
      if (isDifferent) different += 1;
    }
  }
  return different / total;
};

/** 画面の写真と同じに見えるとみなす、違う画素の割合の上限 */
const SAME_LOOK_LIMIT = 0.06;

/** スクロールに合わせて縮むナビなどの動きが終わるのを待つ */
const waitForMotionEnd = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every((animation) => animation.playState !== 'running'),
  );

/** いまの画面の写真の画素 */
const readScreenshot = async (
  page: Page,
  clip?: { x: number; y: number; width: number; height: number },
) => {
  const source = `data:image/png;base64,${(await page.screenshot({ clip })).toString('base64')}`;
  return page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('画素を読めません');
    context.drawImage(image, 0, 0);
    const { width, height } = canvas;
    const pixels = Array.from(context.getImageData(0, 0, width, height).data);
    return { width, pixels };
  }, source);
};

test(
  '一覧や本文の中だけをスクロールしても、張り付いた目次と本文が、見えていた位置のまま画像に写る',
  {
    tag: [
      '@case:storybook-feedback-element-scrolled',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(
      page,
      { width: 1920, height: 560 },
      'pages-scenarios-詳細--default',
    );
    const toc = page
      .getByRole('navigation', { name: '目次' })
      .filter({ visible: true });
    const heading = page.getByRole('heading', { name: '概要', exact: true });
    await expect(toc).toBeVisible({ timeout: 30_000 });
    await heading.evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await waitForMotionEnd(page);
    const tocBox = await getBox(toc);
    const headingBox = await getBox(heading);
    // 高さは画面の全体、幅は見出しの左右120pxまでが写る
    const range = {
      x: Math.round(headingBox.x - 120),
      y: 0,
      width: Math.round(headingBox.width + 240),
      height: 320,
    };
    const screen = await readScreenshot(page, range);

    await openDialogFromMenu(page);
    await startPicking(page);
    await heading.click();

    const preview = await readPreview(page);
    expect([preview.width, preview.height]).toEqual([
      range.width,
      range.height,
    ]);
    expectMarked(preview, { ...headingBox, x: headingBox.x - range.x });
    const tocLeft = tocBox.x - range.x;
    // CI の記録に残るのは落ちた行だけなので、部品ごとに行を分ける
    // 右は画像の端、下は読める高さまで
    const tocArea = {
      x: tocLeft,
      y: tocBox.y,
      width: range.width - tocLeft,
      height: 200,
    };
    expect(countDifference(preview, screen, tocArea)).toBeLessThan(
      SAME_LOOK_LIMIT,
    );
    const textArea = {
      x: 120,
      y: headingBox.y + headingBox.height + 16,
      width: headingBox.width,
      height: 100,
    };
    expect(countDifference(preview, screen, textArea)).toBeLessThan(
      SAME_LOOK_LIMIT,
    );
  },
);

test(
  '入力欄に書いた文字と選択欄で選んだ値は、入力欄の隣の要素を選んでも、文言にも画像にも含まれない',
  {
    tag: [
      '@case:storybook-feedback-element-privacy',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 4つの要素を、書く前と後で2回ずつ画像にする
    test.setTimeout(120_000);
    const form = page.getByRole('form', { name: '絞り込み' });
    const keyword = page.getByRole('textbox', { name: 'キーワード' });
    const system = page.getByRole('combobox', { name: 'システム' });
    const targets = {
      入力欄を含むフォーム: form,
      入力欄: keyword,
      選択欄: system,
      隣の図形: page.getByTestId('lone-icon'),
    };
    const selected = getSelected(page);

    /** それぞれを選んだときの画像と、ダイアログに出る文字 */
    const captureAll = async () => {
      const results: Record<string, { pixels: string; text: string }> = {};
      for (const [name, target] of Object.entries(targets)) {
        await pickAt(page, target);
        const { width, height, pixels } = await readPreview(page);
        // 何も描けていない画像どうしを比べて、同じと判断しない
        expect(new Set(pixels).size).toBeGreaterThan(3);
        results[name] = {
          pixels: `${width}x${height}:${pixels.join()}`,
          text: (await selected.textContent()) ?? '',
        };
        await removeElement(page);
      }
      return results;
    };

    await openStory(page, desktop);
    await expect(getDialog(page)).toBeVisible({ timeout: 30_000 });
    const empty = await captureAll();

    await getDialog(page)
      .getByRole('button', { name: 'キャンセル', exact: true })
      .click();
    await expect(getDialog(page)).toBeHidden();
    await keyword.fill('秘密の計画');
    await system.click();
    await page.getByRole('option', { name: 'エモクロアTRPG' }).click();
    await expect(system).toContainText('エモクロアTRPG');
    await page.getByRole('button', { name: '送るダイアログを開く' }).click();
    await expect(getDialog(page)).toBeVisible();
    const filled = await captureAll();

    for (const name of Object.keys(targets)) {
      expect(filled[name]?.text, name).not.toContain('秘密の計画');
      expect(filled[name]?.text, name).not.toContain('エモクロアTRPG');
      // 書く前と後で画像が1画素も変わらない（画素の列は長いので、比べた結果だけを見る）
      expect(filled[name]?.pixels === empty[name]?.pixels, name).toBe(true);
    }
    // 選んだだけで、画面に書いた内容が消えることもない
    await expect(
      page.getByRole('textbox', { name: 'キーワード', includeHidden: true }),
    ).toHaveValue('秘密の計画');
  },
);

test(
  'PC で「案内を上へ移す」を押すと案内が上に移り、隠れていた要素をクリックで選べる',
  {
    tag: [
      '@case:storybook-feedback-element-guide-move-desktop',
      '@variant:pick-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, desktop, 'pages-feedback-一覧--default');
    await page
      .getByRole('button', { name: 'フィードバックを送る' })
      .click({ timeout: 30_000 });
    await startPicking(page);

    const guide = getGuide(page);
    const post = page.getByRole('link', {
      name: 'プロフィールでアバターを変更できない',
      exact: true,
    });
    const isPostCoveredByGuide = async () => {
      const box = await post.boundingBox();
      if (box === null) throw new Error('投稿が見えません');
      const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      return guide.evaluate(
        (element, { x, y }) =>
          element.contains(document.elementFromPoint(x, y)),
        center,
      );
    };
    expect(await isPostCoveredByGuide()).toBe(true);

    await guide.getByRole('button', { name: '案内を上へ移す' }).click();
    await expect(
      guide.getByRole('button', { name: '案内を下へ移す' }),
    ).toBeVisible();
    expect(await isPostCoveredByGuide()).toBe(false);

    await post.click();
    const selected = getSelected(page);
    await expect(selected).toBeVisible();
    await expect(
      selected.getByText('プロフィールでアバターを変更できない'),
    ).toBeVisible();
    await expect(selected.getByText('リンク', { exact: true })).toBeVisible();
  },
);

test.describe('スマホ', () => {
  test.use({ hasTouch: true });

  test(
    'タップした要素に枠が付き、別の要素をタップすると枠が移り、「この要素を選ぶ」で決まる',
    {
      tag: [
        '@case:storybook-feedback-element-touch',
        '@variant:pick-390',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, smartphone);
      await startPicking(page);
      const guide = getGuide(page);
      const confirm = guide.getByRole('button', {
        name: 'この要素を選ぶ',
        exact: true,
      });
      await expect(confirm).toBeHidden();

      const heading = page.getByRole('heading', { name: '募集', exact: true });
      await heading.tap();
      await expectHighlighted(page, heading);
      await expect(confirm).toBeVisible();
      await expect(guide.getByRole('status')).toContainText('募集');
      await expect(getDialog(page)).toBeHidden();

      const apply = page.getByRole('button', { name: '参加を申し込む' });
      await apply.tap();
      await expectHighlighted(page, apply);
      await expect(guide.getByRole('status')).toContainText('参加を申し込む');

      await confirm.tap();
      const selected = getSelected(page);
      await expect(selected).toBeVisible();
      await expect(selected.getByText('参加を申し込む')).toBeVisible();
      await expect(page.getByText('申し込みの回数: 0')).toHaveCount(1);
    },
  );

  test(
    'スクロールした画面でも、固定された部品と本文が、見えていた位置のまま画像に写る',
    {
      tag: [
        '@case:storybook-feedback-element-scrolled',
        '@variant:pick-390',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      // 画面の全体が写る高さにして、上と下に固定された部品を1枚に入れる
      await openStory(
        page,
        { width: 390, height: 320 },
        'pages-scenarios-詳細--mobile',
      );
      const navigation = page.getByRole('navigation', {
        name: 'モバイルナビゲーション',
      });
      const toc = page.getByRole('button', { name: '目次', exact: true });
      const heading = page.getByRole('heading', { name: '概要', exact: true });
      await expect(navigation).toBeVisible({ timeout: 30_000 });
      await heading.evaluate((node) => {
        window.scrollTo(
          0,
          window.scrollY + node.getBoundingClientRect().y - 110,
        );
      });
      await expect
        .poll(async () => Math.round((await getBox(heading)).y))
        .toBe(110);
      // ナビは、スクロールに気づいてから縮み始める。始まる前に写真を撮らない
      await expect(
        navigation.getByRole('link', { name: /（メニューを広げる）$/ }),
      ).toBeVisible();
      await waitForMotionEnd(page);
      const tocBox = await getBox(toc);
      const navigationBox = await getBox(navigation);
      const textArea = { x: 24, y: 150, width: 342, height: 90 };
      const headingBox = await getBox(heading);
      const screen = await readScreenshot(page);

      await openDialogFromMenu(page);
      await startPicking(page);
      await heading.tap();
      await getGuide(page)
        .getByRole('button', { name: 'この要素を選ぶ' })
        .tap();

      const preview = await readPreview(page);
      expect([preview.width, preview.height]).toEqual([390, 320]);
      expectMarked(preview, headingBox);
      expect(countDifference(preview, screen, tocBox)).toBeLessThan(
        SAME_LOOK_LIMIT,
      );
      expect(countDifference(preview, screen, navigationBox)).toBeLessThan(
        SAME_LOOK_LIMIT,
      );
      expect(countDifference(preview, screen, textArea)).toBeLessThan(
        SAME_LOOK_LIMIT,
      );
    },
  );

  test(
    '「案内を上へ移す」を押すと案内が上に移り、隠れていた下のナビの項目を選べる',
    {
      tag: [
        '@case:storybook-feedback-element-guide-move',
        '@variant:pick-390',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, smartphone, 'pages-sessions-一覧--mobile');
      await openDialogFromMenu(page);
      await startPicking(page);

      const guide = getGuide(page);
      const sessions = page
        .getByRole('navigation', { name: 'モバイルナビゲーション' })
        .getByRole('link', { name: 'セッション', exact: true });
      const getBox = async (locator: Locator) => {
        const box = await locator.boundingBox();
        if (box === null) throw new Error('要素が見えません');
        return box;
      };
      const navigation = await getBox(sessions);
      const before = await getBox(guide);
      // はじめは、案内がナビの項目に重なっている
      expect(before.y).toBeLessThan(navigation.y + navigation.height);
      expect(before.y + before.height).toBeGreaterThan(navigation.y);

      await guide.getByRole('button', { name: '案内を上へ移す' }).tap();
      await expect(
        guide.getByRole('button', { name: '案内を下へ移す' }),
      ).toBeVisible();
      const after = await getBox(guide);
      expect(after.y + after.height).toBeLessThan(smartphone.height / 2);

      await sessions.tap();
      await expectHighlighted(page, sessions);
      await guide.getByRole('button', { name: 'この要素を選ぶ' }).tap();
      const selected = getSelected(page);
      await expect(selected.getByText('セッション')).toBeVisible();
      await expect(selected.getByText('リンク', { exact: true })).toBeVisible();
    },
  );
});
