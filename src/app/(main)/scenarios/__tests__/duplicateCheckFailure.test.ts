import { expect, it, vi } from 'vitest';

import {
  checkDistributeUrlDuplicate,
  checkScenarioNameDuplicate,
} from '../adapter';

import { err } from '@/types/result';

vi.mock('@/lib/supabase/server', () => {
  const query = {
    select: () => query,
    eq: () => query,
    limit: () => query,
    maybeSingle: async () => ({
      data: null,
      error: { message: 'statement timeout' },
    }),
  };
  return { createDbClient: async () => ({ from: () => query }) };
});

// 失敗を「重複なし」にすると、同じシナリオが二重に登録される
it('重複を確かめる問い合わせに失敗したら、重複なしとせずに失敗を返す', async () => {
  const failed = err(new Error('statement timeout'));

  expect(
    await checkScenarioNameDuplicate({ name: '灯台', scenarioSystemId: 's' }),
  ).toEqual(failed);
  expect(
    await checkDistributeUrlDuplicate({
      distributeUrl: 'https://booth.pm/items/1',
    }),
  ).toEqual(failed);
});
