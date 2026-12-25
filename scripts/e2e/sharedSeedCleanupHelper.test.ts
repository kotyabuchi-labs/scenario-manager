import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupE2ESession } from '../../e2e/helpers/cleanup';

vi.mock('@supabase/supabase-js', async (original) => ({
  ...(await original<typeof import('@supabase/supabase-js')>()),
  createClient: vi.fn(() => {
    throw new Error('DBに接続してはいけません。');
  }),
}));

// .env が本番を指したまま、専用の runner を通さずに共有 seed の spec を流した状態。
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'synthetic-service-role');
  vi.stubEnv('SCENARIO_E2E_RUN_ID', undefined);
  vi.stubEnv('SCENARIO_E2E_SHARED_SEED_CONTEXT', undefined);
  vi.stubEnv('SCENARIO_E2E_CREDENTIALS', undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('共有 seed E2E の後始末の接続先', () => {
  it('専用環境の外では、アプリの接続設定を使わず通信前に止める', async () => {
    await expect(cleanupE2ESession('01SESSION')).rejects.toThrow(
      'test:e2e:shared-seed:local',
    );
    expect(createClient).not.toHaveBeenCalled();
  });
});
