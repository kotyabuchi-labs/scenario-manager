import { describe, expect, it, vi } from 'vitest';

import { getFeedbackModerationInfo } from '../adapter';

import { getAppLogger } from '@/lib/logger';
import { err } from '@/types/result';

import type { Database } from '@/db/types';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn<typeof fetch>() }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await vi.importActual<
    typeof import('@supabase/supabase-js')
  >('@supabase/supabase-js');
  return {
    createDbClient: async () =>
      createClient<Database>('http://localhost:9999', 'test-key', {
        global: { fetch: fetchMock },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
  };
});

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('getFeedbackModerationInfo', () => {
  it(
    '取得に失敗したら、空ではなく決まった文言の失敗を返し、原因をログに残す',
    { meta: { commonEvidence: ['feedback-moderation-info-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      fetchMock.mockImplementation(async () =>
        Response.json({ message: 'DB の内部の文言' }, { status: 500 }),
      );

      expect(await getFeedbackModerationInfo(FEEDBACK_ID)).toEqual(
        err(new Error('運営だけが読む項目を取得できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        FEEDBACK_ID,
        expect.objectContaining({ message: 'DB の内部の文言' }),
      );
    },
  );
});
