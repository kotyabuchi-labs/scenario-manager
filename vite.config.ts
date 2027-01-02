import react from '@vitejs/plugin-react';
import { isNil } from 'ramda';
import { defineConfig, loadEnv, type Plugin, runnerImport } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

import { resolve } from 'node:path';

const root = import.meta.dirname;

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
    const { module } = await runnerImport<typeof import('./src/spa/document')>(
      resolve(root, 'src/spa/document.ts'),
      { configFile: false, plugins: [tsconfigPaths({ root })] },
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
 * 手元と E2E では Next.js が窓口なので、静的なファイルを public/spa に置き、next.config.ts の rewrites で向ける。
 */
export default defineConfig(({ mode }) => {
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

  return {
    root: resolve(root, 'src/spa'),
    base: '/spa/',
    publicDir: false,
    plugins: [react(), tsconfigPaths({ root }), documentHead()],
    define: Object.fromEntries(
      [...REQUIRED_ENV, ...OPTIONAL_ENV].map((name) => [
        `process.env.${name}`,
        JSON.stringify(env[name]) ?? 'undefined',
      ]),
    ),
    resolve: {
      alias: {
        'next/link': resolve(root, 'src/spa/next/link.tsx'),
        'next/navigation': resolve(root, 'src/spa/next/navigation.ts'),
      },
    },
    css: { postcss: root },
    server: { port: 3001, strictPort: true, fs: { allow: [root] } },
    build: {
      outDir: resolve(root, 'public/spa'),
      emptyOutDir: true,
      // Next.js の既定と同じ範囲のブラウザーに合わせ、-webkit-backdrop-filter などを補う
      target: ['chrome111', 'edge111', 'firefox111', 'safari16.4'],
      cssMinify: 'lightningcss',
      assetsInlineLimit: 0,
    },
  };
});
