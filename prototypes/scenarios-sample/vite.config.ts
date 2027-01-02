import pandacss from '@pandacss/dev/postcss';
import react from '@vitejs/plugin-react';
import {
  defineConfig,
  loadEnv,
  normalizePath,
  type Plugin,
  type UserConfig,
} from 'vite';

import { resolve } from 'node:path';

// `vite build` で画面（静的ファイル）、`vite build --mode worker` で API の Worker を作る
const here = import.meta.dirname;
const root = resolve(here, '../..');

/** 'use server' のファイルと、Worker の actionModules の名前 */
const ACTION_MODULES: Record<string, string> = {
  'src/app/(main)/scenarios/[id]/actions.ts': 'scenarios',
  'src/app/(main)/notifications/actions.ts': 'notifications',
  'src/app/(auth)/logout/actions.ts': 'logout',
};

/** 'use server' の関数を、ブラウザーでは API の呼び出しに差し替える（Next がしていることと同じ） */
const serverActions = (): Plugin => ({
  name: 'server-actions',
  enforce: 'pre',
  transform(code, id) {
    if (!/^['"]use server['"]/m.test(code)) return null;
    const file = id.slice(normalizePath(root).length + 1);
    // このサンプルで載せていないもの（フィードバックの送信・新規登録など）は 404 になり、保存の失敗として出る
    const name = ACTION_MODULES[file] ?? 'not-in-sample';
    const functions = [...code.matchAll(/^export const (\w+) = async/gm)];
    return {
      code: [
        `import { callAction } from ${JSON.stringify(normalizePath(resolve(here, 'src/callAction.ts')))};`,
        ...functions.map(
          ([, fn]) =>
            `export const ${fn} = (...args) => callAction('${name}/${fn}', args);`,
        ),
      ].join('\n'),
      map: null,
    };
  },
});

export default defineConfig(({ mode }): UserConfig => {
  const isWorker = mode === 'worker';
  // 今のアプリと同じ .env を読む。画面に入るのは NEXT_PUBLIC_ の値だけ
  const env = loadEnv('development', root, 'NEXT_PUBLIC_');
  for (const name of [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  ])
    if (!env[name])
      throw new Error(`リポジトリの .env に ${name} がありません`);
  const shims = resolve(here, isWorker ? 'worker/shims' : 'src/shims');
  const serverShim = (name: string) =>
    resolve(shims, isWorker ? name : 'serverOnly.ts');
  const own = (name: string) => resolve(here, 'node_modules', name);
  return {
    root: here,
    publicDir: isWorker ? false : resolve(root, 'public'),
    plugins: [react(), ...(isWorker ? [] : [serverActions()])],
    define: {
      ...Object.fromEntries(
        [
          'NEXT_PUBLIC_SUPABASE_URL',
          'NEXT_PUBLIC_SUPABASE_ANON_KEY',
          'NEXT_PUBLIC_APP_VERSION',
        ].map((name) => [
          `process.env.${name}`,
          JSON.stringify(env[name]) ?? 'undefined',
        ]),
      ),
      'process.env.R2_PUBLIC_URL': 'undefined',
      'process.env.NODE_ENV': '"production"',
    },
    // PandaCSS は動かした場所から src を探すので、リポジトリのルートを渡す（postcss の版が2つあり型が合わない）
    css: { postcss: { plugins: [pandacss({ cwd: root }) as never] } },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: [
        {
          find: /^@\/styled-system\//,
          replacement: `${normalizePath(root)}/styled-system/`,
        },
        ...(isWorker
          ? [
              {
                find: /^@\/lib\/supabase\/server$/,
                replacement: resolve(shims, 'supabaseServer.ts'),
              },
            ]
          : []),
        { find: /^@\//, replacement: `${normalizePath(root)}/src/` },
        // nuqs からも、このフォルダーの node_modules を見せる
        {
          find: /^@tanstack\/react-router$/,
          replacement: own('@tanstack/react-router'),
        },
        {
          find: /^next\/navigation$/,
          replacement: resolve(shims, 'navigation.ts'),
        },
        {
          find: /^next\/link$/,
          replacement: resolve(here, 'src/shims/link.tsx'),
        },
        {
          find: /^next\/image$/,
          replacement: resolve(here, 'src/shims/image.tsx'),
        },
        { find: /^next\/cache$/, replacement: serverShim('cache.ts') },
        { find: /^next\/headers$/, replacement: serverShim('headers.ts') },
        { find: /^next\/server$/, replacement: serverShim('server.ts') },
        {
          find: /^@opennextjs\/cloudflare$/,
          replacement: serverShim('cloudflare.ts'),
        },
      ],
    },
    ...(isWorker
      ? {
          ssr: {
            target: 'webworker' as const,
            noExternal: true,
            external: ['node:async_hooks'],
            resolve: { conditions: ['workerd', 'worker', 'browser', 'module'] },
          },
          build: {
            ssr: resolve(here, 'worker/index.ts'),
            outDir: resolve(here, 'dist/worker'),
            emptyOutDir: true,
            minify: true,
            rollupOptions: { output: { entryFileNames: 'index.js' } },
          },
        }
      : {
          build: {
            outDir: resolve(here, 'dist/client'),
            emptyOutDir: true,
            chunkSizeWarningLimit: 2000,
          },
        }),
  };
});
