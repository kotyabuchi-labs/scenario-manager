/**
 * 画面を移す前と後を、動いているアプリで撮り、1画素ずつ比べる（docs/plans/vite-hono-migration.md）。
 *
 *   bash scripts/spa-parity/up.sh && bash scripts/spa-parity/up.sh after
 *   pnpm exec tsx scripts/spa-parity/run.ts [--only about]
 *
 * 結果は test-results/spa-parity/ に置く。差があるか、撮れない画面があれば、終了コード 1 で終わる。
 */
import { type Browser, chromium, expect, type Page } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { isNil } from 'ramda';

import { MEMBER_PASSWORD, userEmail, VIEWERS } from './seeded';

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import type { ParityScreen } from './types';

process.loadEnvFile('/tmp/spa-parity/env');

/** up.sh が作る、API から DB への入口 */
const REST_CONTAINER = 'supabase_rest_spa-parity';
/** 読み込み中の表示に替わるまで待つ時間 */
const LOADING_SETTLE_MS = 2_000;
const OUTPUT = resolve('test-results/spa-parity');
const VIEWPORTS = {
  pc: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;
type Device = keyof typeof VIEWPORTS;
type Cookie = { name: string; value: string };

const { values: options } = parseArgs({
  options: {
    before: { type: 'string', default: 'http://localhost:3100' },
    after: { type: 'string', default: 'http://localhost:3200' },
    only: { type: 'string', default: '' },
  },
});

const required = (name: string) => {
  const value = process.env[name];
  if (isNil(value)) throw new Error(`環境変数 ${name} がありません`);
  return value;
};

/** 手元のデータの利用者でログインした Cookie を作る。 */
const login = async (viewer: keyof typeof VIEWERS): Promise<Cookie[]> => {
  const cookies: Cookie[] = [];
  const supabase = createServerClient(
    required('NEXT_PUBLIC_SUPABASE_URL'),
    required('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    {
      cookies: {
        getAll: () => [],
        setAll: (added) => {
          cookies.push(...added.map(({ name, value }) => ({ name, value })));
        },
      },
    },
  );
  const { error } = await supabase.auth.signInWithPassword({
    email: userEmail(VIEWERS[viewer]),
    password: MEMBER_PASSWORD,
  });
  if (!isNil(error)) throw error;
  return cookies;
};

const openPage = async (
  browser: Browser,
  origin: string,
  device: Device,
  cookies: Cookie[],
  now: Date,
) => {
  const context = await browser.newContext({
    viewport: VIEWPORTS[device],
    isMobile: device === 'phone',
    hasTouch: device === 'phone',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    reducedMotion: 'reduce',
  });
  await context.addCookies(
    cookies.map((cookie) => ({ ...cookie, url: origin })),
  );
  const page = await context.newPage();
  await page.clock.setFixedTime(now);
  return page;
};

/** 撮りたいものが出ているかを確かめる。別の画面どうしが一致しても、合格にしないため。 */
const expectShown = async (
  page: Page,
  { shows, viewer, state }: ParityScreen,
) => {
  await expect(
    page.getByText(shows).filter({ visible: true }).first(),
  ).toBeVisible();
  // PC=サイドメニュー / スマホ=ヘッダーのアバター。障害の間は出ない
  if (viewer !== 'guest' && state !== 'failed')
    await expect(
      page
        .getByRole('link', { name: 'マイページ', exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
};

/** 読み込み中の通信と絵が無くなるまで待ってから、ページ全体を撮る。 */
const shoot = async (page: Page, origin: string, screen: ParityScreen) => {
  let isPaused = false;
  try {
    const response = await page.goto(`${origin}${screen.path}`, {
      waitUntil: 'networkidle',
    });
    if (response?.status() !== (screen.status ?? 200))
      throw new Error(`${origin}${screen.path} が ${response?.status()} です`);
    if (screen.state === 'loading') {
      // DB を応答しないままにして移る。撮り終えたら戻す
      docker('pause');
      isPaused = true;
      await screen.prepare?.(page);
      await page.waitForTimeout(LOADING_SETTLE_MS);
    } else {
      await screen.prepare?.(page);
      await page.waitForLoadState('networkidle');
    }
    await expectShown(page, screen);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((image) =>
          image.decode().catch(() => undefined),
        ),
      );
    });
    return await page.screenshot({
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
    });
  } finally {
    if (isPaused) docker('unpause');
    await page.context().close();
  }
};

/** 左上をそろえ、大きい方の大きさに広げる。はみ出た部分は、必ず差として数える。 */
const extend = (image: PNG, width: number, height: number) => {
  const extended = new PNG({ width, height });
  for (let offset = 0; offset < extended.data.length; offset += 4)
    extended.data.set([255, 0, 255, 255], offset);
  PNG.bitblt(image, extended, 0, 0, image.width, image.height, 0, 0);
  return extended;
};

const compare = (beforeImage: Buffer, afterImage: Buffer) => {
  const images = [beforeImage, afterImage].map((image) => PNG.sync.read(image));
  const width = Math.max(...images.map((image) => image.width));
  const height = Math.max(...images.map((image) => image.height));
  const [before, after] = images.map((image) => extend(image, width, height));
  if (isNil(before) || isNil(after)) throw new Error('画像がありません');
  const diff = new PNG({ width, height });
  const count = pixelmatch(before.data, after.data, diff.data, width, height, {
    threshold: 0,
    includeAA: true,
  });
  // 前・後・差を横に並べる
  const sheet = new PNG({ width: width * 3, height });
  for (const [index, image] of [before, after, diff].entries())
    PNG.bitblt(image, sheet, 0, 0, width, height, width * index, 0);
  return { count, sheet: PNG.sync.write(sheet) };
};

const loadScreens = async () => {
  const folder = join(import.meta.dirname, 'screens');
  const groups = await Promise.all(
    readdirSync(folder).map(
      async (file): Promise<{ screens: ParityScreen[] }> =>
        import(join(folder, file)),
    ),
  );
  return groups
    .flatMap(({ screens }) => screens)
    .filter(({ name }) => name.includes(options.only));
};

const docker = (command: string, ...options: string[]) =>
  execFileSync('docker', [command, ...options, REST_CONTAINER], {
    encoding: 'utf8',
  });

const runSql = (sql: string) =>
  execFileSync(
    'docker',
    [
      ...['exec', '-i', '-e', 'PGPASSWORD=postgres'],
      required('DB_CONTAINER'),
      ...['psql', '-U', 'supabase_admin', '-d', 'postgres'],
      ...['-v', 'ON_ERROR_STOP=1', '-q'],
    ],
    { input: sql, stdio: ['pipe', 'ignore', 'inherit'] },
  );

/** すべての読み書きを失敗させるか、元に戻す。効き始めるまで待つ。 */
const setOutage = async (isOutage: boolean) => {
  runSql(
    isOutage
      ? `
        CREATE OR REPLACE FUNCTION public.parity_outage() RETURNS void
          LANGUAGE plpgsql AS $$ BEGIN RAISE SQLSTATE 'PT503'; END $$;
        ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.parity_outage';
        NOTIFY pgrst, 'reload config';`
      : `
        ALTER ROLE authenticator RESET pgrst.db_pre_request;
        NOTIFY pgrst, 'reload config';`,
  );
  await expect
    .poll(async () => {
      const response = await fetch(
        `${required('NEXT_PUBLIC_SUPABASE_URL')}/rest/v1/tags?limit=1`,
        { headers: { apikey: required('NEXT_PUBLIC_SUPABASE_ANON_KEY') } },
      );
      return response.status;
    })
    .toBe(isOutage ? 503 : 200);
};

/** 前の実行が途中で止まっていても、DB を普通の状態に戻す。 */
const resetDatabase = async () => {
  if (docker('inspect', '-f', '{{.State.Paused}}').trim() === 'true')
    docker('unpause');
  await setOutage(false);
};

const main = async () => {
  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });
  await resetDatabase();
  const screens = await loadScreens();
  if (screens.length === 0) throw new Error('見比べる画面がありません');
  const now = new Date();
  const browser = await chromium.launch();
  let failures = 0;

  const check = async (targets: ParityScreen[]) => {
    for (const screen of targets)
      for (const device of ['pc', 'phone'] as const) {
        const take = async (origin: string) => {
          // ログインの期限が切れないよう、撮るたびにログインする
          const cookies =
            screen.viewer === 'guest' ? [] : await login(screen.viewer);
          const page = await openPage(browser, origin, device, cookies, now);
          return shoot(page, origin, screen);
        };
        const before = await take(options.before);
        const again = compare(before, await take(options.before)).count;
        const { count, sheet } = compare(before, await take(options.after));
        const name = `${screen.name}-${device}`;
        if (count > 0) writeFileSync(join(OUTPUT, `${name}.png`), sheet);
        if (count > 0 || again > 0) failures += 1;
        console.log(
          `${count === 0 ? '一致' : '差あり'} ${name}: ${count}画素（移す前どうしの差 ${again}画素）`,
        );
      }
  };
  try {
    await check(screens.filter(({ state }) => state !== 'failed'));
    const failed = screens.filter(({ state }) => state === 'failed');
    if (failed.length > 0) {
      await setOutage(true);
      await check(failed);
    }
  } finally {
    await setOutage(false);
    await browser.close();
  }
  process.exitCode = failures > 0 ? 1 : 0;
};

await main();
