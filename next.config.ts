import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import {
  getScenarioImageBaseUrl,
  SCENARIO_IMAGE_PREFIX,
} from './src/lib/storage/scenarioImages';

import type { NextConfig } from 'next';

const isolatedBuildId = process.env.SCENARIO_E2E_BUILD_ID;
if (!isNil(isolatedBuildId) && !/^[a-f0-9]{12}$/.test(isolatedBuildId)) {
  throw new Error('SCENARIO_E2E_BUILD_IDが不正です。');
}
const isE2eBuild = process.env.SCENARIO_E2E_BUILD === '1';

const nextConfig: NextConfig = {
  typedRoutes: true,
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
