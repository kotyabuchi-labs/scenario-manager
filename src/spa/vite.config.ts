import react from '@vitejs/plugin-react';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { isNil } from 'ramda';
import { defineConfig, loadEnv, type Plugin, runnerImport } from 'vite';

import { listScreenPaths, toBuildFolder } from './screenPath.ts';

import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** 画面に埋め込む値。無ければビルドを止める */
const REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
];
/** 無くても動く値 */
const OPTIONAL_ENV = ['NEXT_PUBLIC_APP_VERSION'];

/** 画面のプログラムより先に効かせる配色と地の色を、HTML に書き込む。 */
const documentHead = (): Plugin => ({
  name: 'document-head',
  async transformIndexHtml(html) {
    const { module } = await runnerImport<typeof import('./document')>(
      resolve(import.meta.dirname, 'document.ts'),
      { configFile: false, root, resolve: { tsconfigPaths: true } },
    );
    const { toneInitScript, bodyClass } = module.documentHead;
    return {
      html: html.replace('<body>', `<body class="${bodyClass}">`),
      tags: [
        { tag: 'script', children: toneInitScript, injectTo: 'head-prepend' },
      ],
    };
  },
});

/**
 * Next.js から移した画面のビルド。
 * 手元と E2E では Next.js が窓口なので、静的なファイルを public に置き、next.config.ts の rewrites で向ける。
 * ルートに置くと Storybook と vite preview が自動で読むので、ここに置いて --config で指す。
 */
export default defineConfig(({ mode, command }) => {
  const env = {
    // E2E には、専用の環境の値だけを渡す
    ...(process.env.SCENARIO_E2E_BUILD === '1'
      ? {}
      : loadEnv(mode, root, 'NEXT_PUBLIC_')),
    ...process.env,
  };
  const missing = REQUIRED_ENV.filter((name) => isNil(env[name]));
  if (missing.length > 0)
    throw new Error(`環境変数がありません: ${missing.join(', ')}`);
  const folder = toBuildFolder(process.env.SCENARIO_E2E_BUILD_ID);

  return {
    root: import.meta.dirname,
    base: `/${folder}/`,
    publicDir: false,
    plugins: [react(), documentHead()],
    define: {
      ...Object.fromEntries(
        [...REQUIRED_ENV, ...OPTIONAL_ENV].map((name) => [
          `process.env.${name}`,
          JSON.stringify(env[name]) ?? 'undefined',
        ]),
      ),
      'process.env.UNMOVED_SCREENS': JSON.stringify(
        listScreenPaths(
          readdirSync(resolve(root, 'src/app'), {
            recursive: true,
            encoding: 'utf8',
          }),
          'page.tsx',
        ).join(' '),
      ),
      // 開発中の next/image は、許した配信元の一覧が無いと外の画像で止まる（本番は Next.js の側で確かめる）
      ...(command === 'serve'
        ? {
            'process.env.__NEXT_IMAGE_OPTS': JSON.stringify({
              ...imageConfigDefault,
              remotePatterns: [{ protocol: 'https', hostname: '**' }],
            }),
          }
        : {}),
    },
    resolve: {
      tsconfigPaths: true,
      alias: {
        'next/link': resolve(import.meta.dirname, 'next/link.tsx'),
        'next/navigation': resolve(import.meta.dirname, 'next/navigation.ts'),
      },
    },
    css: { postcss: root },
    server: { port: 3001, strictPort: true, fs: { allow: [root] } },
    build: {
      outDir: resolve(root, 'public', folder),
      emptyOutDir: true,
      // Next.js の既定と同じ範囲のブラウザーに合わせ、-webkit-backdrop-filter などを補う
      target: ['chrome111', 'edge111', 'firefox111', 'safari16.4'],
      assetsInlineLimit: 0,
      // next/image が持つ Next.js 向けの指定は、ここでは意味を持たない
      rolldownOptions: { checks: { moduleLevelDirective: false } },
    },
  };
});
