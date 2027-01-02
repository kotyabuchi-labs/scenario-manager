import { beforeEach, vi } from 'vitest';

import { resetIntegrationBucket } from './src/__tests__/helpers/integrationBucket';
import { readIntegrationConnection } from './src/__tests__/helpers/integrationFixture';

const connection = readIntegrationConnection();
process.env.NEXT_PUBLIC_SUPABASE_URL = connection.manifest.apiUrl;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = connection.anonKey;
Reflect.deleteProperty(process.env, 'SUPABASE_SERVICE_ROLE_KEY');

// production server/auth/adapter/RPCは実物を使用し、Nextのrequest境界と、手元に無いR2だけを置換する。
vi.mock('next/headers', async () => {
  const { integrationCookies } = await import(
    './src/__tests__/helpers/integrationRequest'
  );
  return { cookies: async () => integrationCookies() };
});
// 画面からの API の呼び出しを、本物の登録にその場でつなぐ（src/lib/api/__mocks__/client.ts）
vi.mock('@/lib/api/client');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@opennextjs/cloudflare', async () => {
  const { integrationBucket } = await import(
    './src/__tests__/helpers/integrationBucket'
  );
  return {
    getCloudflareContext: () => ({
      env: {
        FEEDBACK_SCREENSHOTS: integrationBucket,
        SCENARIO_IMAGES: integrationBucket,
      },
    }),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  resetIntegrationBucket();
});
