/**
 * 画面を移す前と後を、動いているアプリで撮り、1画素ずつ比べる（docs/plans/vite-hono-migration.md）。
 *
 *   bash scripts/spa-parity/up.sh && bash scripts/spa-parity/up.sh after
 *   pnpm exec tsx scripts/spa-parity/run.ts [--only about]
 *
 * 結果は test-results/spa-parity/ に置く。差があるか、撮れない画面があれば、終了コード 1 で終わる。
 */
import { type Browser, chromium } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { isNil } from 'ramda';

import { MEMBER_PASSWORD, userEmail, VIEWERS } from './seeded';

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import type { ParityScreen } from './types';

process.loadEnvFile('/tmp/spa-parity/env');

/** up.sh が作る、API から DB への入口 */
const REST_CONTAINER = 'supabase_rest_spa-parity';
/** DB への入口が、設定を読み直すまで待つ時間 */
const CONFIG_RELOAD_MS = 1_000;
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

/** 読み込み中の通信と絵が無くなるまで待ってから、ページ全体を撮る。 */
const shoot = async (
  browser: Browser,
  origin: string,
  screen: ParityScreen,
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
  try {
    await context.addCookies(
      cookies.map((cookie) => ({ ...cookie, url: origin })),
    );
    const page = await context.newPage();
    await page.clock.setFixedTime(now);
    await page.goto(`${origin}${screen.path}`, { waitUntil: 'networkidle' });
    if (screen.state === 'loading') {
      // 入口を応答しないままにして移る。撮り終えたら戻す
      execFileSync('docker', ['pause', REST_CONTAINER], { stdio: 'ignore' });
      await screen.prepare?.(page);
      await page.waitForTimeout(LOADING_SETTLE_MS);
    } else {
      await screen.prepare?.(page);
      await page.waitForLoadState('networkidle');
    }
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
    if (screen.state === 'loading')
      execFileSync('docker', ['unpause', REST_CONTAINER], { stdio: 'ignore' });
    await context.close();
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

/** すべての読み書きが 503 で失敗する間に処理を行い、必ず戻す。 */
const duringOutage = async (run: () => Promise<void>) => {
  runSql(`
    CREATE OR REPLACE FUNCTION public.parity_outage() RETURNS void
      LANGUAGE plpgsql AS $$ BEGIN RAISE SQLSTATE 'PT503'; END $$;
    ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.parity_outage';
    NOTIFY pgrst, 'reload config';
  `);
  await setTimeout(CONFIG_RELOAD_MS);
  try {
    await run();
  } finally {
    runSql(`
      ALTER ROLE authenticator RESET pgrst.db_pre_request;
      NOTIFY pgrst, 'reload config';
    `);
  }
};

const main = async () => {
  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });
  const screens = await loadScreens();
  if (screens.length === 0) throw new Error('見比べる画面がありません');
  const cookies = {
    guest: [],
    member: await login('member'),
    moderator: await login('moderator'),
  };
  const now = new Date();
  const browser = await chromium.launch();
  let failures = 0;

  const check = async (targets: ParityScreen[]) => {
    for (const screen of targets)
      for (const device of ['pc', 'phone'] as const) {
        const take = (origin: string) =>
          shoot(browser, origin, screen, device, cookies[screen.viewer], now);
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
    if (failed.length > 0) await duringOutage(() => check(failed));
  } finally {
    await browser.close();
  }
  process.exitCode = failures > 0 ? 1 : 0;
};

await main();
