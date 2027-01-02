import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { api } from '@/server/api';

const ROOT = path.resolve(import.meta.dirname, '../..');
const APP_DIR = path.join(ROOT, 'src/app');
const ROUTE_FILE_PATTERN = /^(?:page(?:\.spa)?\.tsx|route\.ts)$/;
/** Next.js が src/app の特別なファイルと画像の最適化から作るパス */
const GENERATED_PATHS = [
  '/_next/image',
  '/apple-icon.png',
  '/manifest.webmanifest',
  '/robots.txt',
];

const wranglerSchema = z.object({
  assets: z.object({
    // run_worker_first と一緒に使うとき、OpenNext のビルドはこの値でないと止まる
    html_handling: z.literal('none'),
    not_found_handling: z.literal('404-page'),
    run_worker_first: z.array(z.string()),
  }),
});

const readAssetsConfig = () => {
  const { config, error } = ts.parseConfigFileTextToJson(
    'wrangler.jsonc',
    readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8'),
  );
  expect(error).toBeUndefined();
  return wranglerSchema.parse(config).assets;
};

/** Hono の API を受ける、Next.js の側の口。URL は Hono の登録から数える */
const HONO_RECEIVER = path.join('api', '[...path]', 'route.ts');

/** Hono に登録した API のパスを、動的な部分に見本の値を入れて並べる */
const listApiPaths = (): string[] =>
  api.routes.map(({ path: pathname }) => pathname.replace(/:[^/]+/g, 'sample'));

/** src/app の画面と API のパスを、動的な部分に見本の値を入れて並べる */
const listAppPaths = (): string[] =>
  readdirSync(APP_DIR, { recursive: true, encoding: 'utf8' })
    .filter(
      (file) =>
        ROUTE_FILE_PATTERN.test(path.basename(file)) && file !== HONO_RECEIVER,
    )
    .map((file) => {
      const segments = path
        .dirname(file)
        .split(path.sep)
        .filter((segment) => segment !== '.' && !/^\(.+\)$/.test(segment))
        .map((segment) => (segment.startsWith('[') ? 'sample' : segment));
      return `/${segments.join('/')}`;
    });

/** Cloudflare と同じく、* はスラッシュも含めた任意の文字列に当てる */
const matchesPattern = (pattern: string, pathname: string): boolean => {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(pathname);
};

describe('Worker に届けるパスの一覧（wrangler.jsonc の run_worker_first）', () => {
  const { run_worker_first: patterns } = readAssetsConfig();
  const realPaths = [...listAppPaths(), ...listApiPaths(), ...GENERATED_PATHS];
  const reachesWorker = (pathname: string) =>
    patterns.some((pattern) => matchesPattern(pattern, pathname));

  it('すべての画面と API が Worker に届く', () => {
    expect(realPaths).toContain('/');
    expect(realPaths).toContain('/sessions/sample/schedule/confirm');
    expect(realPaths).toContain('/api/notifications/sample/read');
    expect(realPaths.filter((pathname) => !reachesWorker(pathname))).toEqual(
      [],
    );
  });

  it('どの画面や API にも当たらないパターンが残っていない', () => {
    expect(
      patterns.filter(
        (pattern) =>
          !realPaths.some((pathname) => matchesPattern(pattern, pathname)),
      ),
    ).toEqual([]);
  });

  it('存在しない URL は Worker に届かず、静的な 404 のページになる', () => {
    for (const pathname of [
      '/x7f3k2',
      '/wp-login.php',
      '/random/a/b',
      '/api/x7f3k2',
      '/_next/static/x7f3k2.js',
    ]) {
      expect(reachesWorker(pathname), pathname).toBe(false);
    }
    expect(existsSync(path.join(ROOT, 'public/404.html'))).toBe(true);
  });
});
