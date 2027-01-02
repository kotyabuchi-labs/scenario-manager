import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import {
  getScenarioImageBaseUrl,
  SCENARIO_IMAGE_PREFIX,
} from './src/lib/storage/scenarioImages';
import { toScreenPath } from './src/spa/screenPath';

import { readdirSync } from 'node:fs';

import type { NextConfig } from 'next';

const isolatedBuildId = process.env.SCENARIO_E2E_BUILD_ID;
if (!isNil(isolatedBuildId) && !/^[a-f0-9]{12}$/.test(isolatedBuildId)) {
  throw new Error('SCENARIO_E2E_BUILD_IDが不正です。');
}
const isE2eBuild = process.env.SCENARIO_E2E_BUILD === '1';

/** 開発中は Vite の開発サーバー（pnpm dev が一緒に起動する）、それ以外は public/spa に作ったファイルを返す */
const SPA_ORIGIN =
  process.env.NODE_ENV === 'development' ? 'http://localhost:3001' : '';

/** Vite + Hono に移した画面（src/app の page.spa.tsx）。URL を変えずに、静的な HTML を返す */
const movedScreenRewrites = () =>
  readdirSync('src/app', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('page.spa.tsx'))
    .map((file) => ({
      source: toScreenPath(file.replaceAll('\\', '/')),
      destination: `${SPA_ORIGIN}/spa/index.html`,
    }));

const nextConfig: NextConfig = {
  typedRoutes: true,
  rewrites: async () => [
    ...movedScreenRewrites(),
    ...(SPA_ORIGIN === ''
      ? []
      : [{ source: '/spa/:path*', destination: `${SPA_ORIGIN}/spa/:path*` }]),
  ],
  // E2E の本番ビルドを開発サーバーの生成物から分離する。
  ...(isE2eBuild
    ? {
        distDir: isNil(isolatedBuildId)
          ? '.next-e2e'
          : `.next-e2e/build-${isolatedBuildId}`,
      }
    : {}),
  ...(isE2eBuild && !isNil(isolatedBuildId)
    ? {
        typescript: {
          // 同じ型を CI の Production typecheck が全体で検査し、最終ゲートがその成功を必須にしている。
          // E2E のビルドごとに繰り返すと約30秒かかるので省く。本番用のビルドでは省かない。
          ignoreBuildErrors: true,
          tsconfigPath: `test-results/environments/builds/${isolatedBuildId}/tsconfig.json`,
        },
      }
    : {}),
  headers: async () => {
    if (!isE2eBuild || isNil(isolatedBuildId)) return [];
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'x-scenario-e2e-build-id',
            value: isolatedBuildId,
          },
        ],
      },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '6mb' },
    optimizePackageImports: [
      '@phosphor-icons/react',
      '@phosphor-icons/react/ssr',
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.discordapp.com',
        port: '',
        pathname: '/**/*.png',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        port: '',
        pathname: '/vi/**',
      },
      new URL(`${getScenarioImageBaseUrl()}/${SCENARIO_IMAGE_PREFIX}**`),
    ],
  },
};

export default nextConfig;

if (process.env.NODE_ENV === 'development' && !isE2eBuild) {
  void initOpenNextCloudflareForDev();
}
