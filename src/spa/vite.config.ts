import react from '@vitejs/plugin-react';
import { isNil } from 'ramda';
import {
  defineConfig,
  type IndexHtmlTransformContext,
  type InlineConfig,
  loadEnv,
  type Plugin,
  runnerImport,
} from 'vite';

import { listScreenPaths, toBuildFolder } from './screenPath.ts';
import { toStartEarlyScript } from './startEarly.ts';

import { readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** 画面に埋め込む値。無ければビルドを止める */
const REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
];
/** 無くても動く値 */
const OPTIONAL_ENV = ['NEXT_PUBLIC_APP_VERSION'];

/** 画面のプログラムを、ビルドの途中で動かして読む。 */
const importScreenModule = async <Module>(
  file: string,
  config: InlineConfig = {},
) => {
  const { module } = await runnerImport<Module>(
    resolve(import.meta.dirname, file),
    { configFile: false, root, ...config },
  );
  return module;
};

/** 画面のプログラムより先に効かせる配色と地の色を、HTML に書き込む。 */
const documentHead = (): Plugin => ({
  name: 'document-head',
  async transformIndexHtml(html) {
    const { documentHead: head } = await importScreenModule<
      typeof import('./document')
    >('document.ts', { resolve: { tsconfigPaths: true } });
    const { toneInitScript, bodyClass } = head;
    return {
      html: html.replace('<body>', `<body class="${bodyClass}">`),
      tags: [
        { tag: 'script', children: toneInitScript, injectTo: 'head-prepend' },
      ],
    };
  },
});

type Chunk = Extract<
  NonNullable<IndexHtmlTransformContext['bundle']>[string],
  { type: 'chunk' }
>;

/** 開いた画面のプログラムと最初の API を、HTML から読み始める。開発サーバーでは、分かれたファイルが無いので何もしない。 */
const earlyStart = (base: string, config: InlineConfig): Plugin => ({
  name: 'early-start',
  async transformIndexHtml(html, { bundle, chunk: entry }) {
    if (isNil(bundle) || isNil(entry)) return html;
    const chunks = Object.values(bundle).filter(
      (output): output is Chunk => output.type === 'chunk',
    );
    /** そのファイルと、読み込むと続けて要るファイル */
    const collect = (chunk: Chunk, found = new Set<Chunk>()) => {
      if (found.has(chunk)) return found;
      found.add(chunk);
      for (const name of chunk.imports) {
        const next = bundle[name];
        if (next?.type === 'chunk') collect(next, found);
      }
      return found;
    };
    const started = collect(entry);
    const { firstRequests: requests } = await importScreenModule<
      typeof import('./firstRequests')
    >('firstRequests.ts', config);
    const app = resolve(root, 'src/app');
    const screens = Object.keys(requests)
      .filter((file) => file.endsWith('page.spa.tsx'))
      .map((page) => {
        const folders = page.split('/').slice(0, -1);
        const parts = [
          ...[...folders, ''].map((__, depth) =>
            [...folders.slice(0, depth), 'layout.spa.tsx'].join('/'),
          ),
          page,
        ].filter((file) => file in requests);
        const needed = new Set(
          parts.flatMap((part) => {
            const chunk = chunks.find(
              ({ facadeModuleId }) =>
                !isNil(facadeModuleId) &&
                relative(app, facadeModuleId) === part,
            );
            return isNil(chunk) ? [] : [...collect(chunk)];
          }),
        ).difference(started);
        return {
          url: listScreenPaths([page], 'page.spa.tsx').join(''),
          files: [...needed].flatMap(({ fileName, viteMetadata }) => [
            `${base}${fileName}`,
            ...[...(viteMetadata?.importedCss ?? [])].map(
              (css) => `${base}${css}`,
            ),
          ]),
          requests: parts.flatMap((part) => requests[part] ?? []),
        };
      });
    // 文字コードの指定より前に長いものを置かず、読み込みを待たせるスタイルシートよりは前に置く
    return html.replace(
      '</title>',
      () => `</title>\n    <script>${toStartEarlyScript(screens)}</script>`,
    );
  },
});

/**
 * Next.js から移した画面のビルド。
 * 手元と E2E では Next.js が窓口なので、静的なファイルを public に置き、next.config.ts の rewrites で向ける。
 * ルートに置くと Storybook と vite preview が自動で読むので、ここに置いて --config で指す。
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
  const folder = toBuildFolder(process.env.SCENARIO_E2E_BUILD_ID);
  const base = `/${folder}/`;
  const define = {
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
  };
  const moduleResolution = {
    tsconfigPaths: true,
    alias: {
      'next/image': resolve(import.meta.dirname, 'next/image.tsx'),
      'next/link': resolve(import.meta.dirname, 'next/link.tsx'),
      'next/navigation': resolve(import.meta.dirname, 'next/navigation.ts'),
    },
  };

  return {
    root: import.meta.dirname,
    base,
    publicDir: false,
    plugins: [
      react(),
      documentHead(),
      earlyStart(base, {
        define,
        resolve: moduleResolution,
        plugins: [react()],
      }),
    ],
    define,
    resolve: moduleResolution,
    css: { postcss: root },
    server: { port: 3001, strictPort: true, fs: { allow: [root] } },
    build: {
      outDir: resolve(root, 'public', folder),
      emptyOutDir: true,
      // Next.js の既定と同じ範囲のブラウザーに合わせ、-webkit-backdrop-filter などを補う
      target: ['chrome111', 'edge111', 'firefox111', 'safari16.4'],
      assetsInlineLimit: 0,
      // 'use client' は、ここでは意味を持たない
      rolldownOptions: { checks: { moduleLevelDirective: false } },
    },
  };
});
