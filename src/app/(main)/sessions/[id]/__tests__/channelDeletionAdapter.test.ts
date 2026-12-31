import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requestChannelDeletion } from '../channelDeletionAdapter';

import { createDbClient } from '@/lib/supabase/server';
import { ok } from '@/types/result';

import type { Database } from '@/db/types';

// 呼び出しは実SDKで組み立て、リクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01K00000000000000000000001';
const CAUSE = 'connection to 10.0.0.5 failed';

const respond = (body: { code?: string; message: string }, status: number) =>
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: { fetch: async () => Response.json(body, { status }) },
    }),
  );

describe('requestChannelDeletion', () => {
  beforeEach(() => {
    logError.mockClear();
  });

  it(
    'DB の関数が失敗すると、原因をログにだけ残し、応答には含めない',
    { meta: { commonEvidence: ['request-session-channel-deletion-failure'] } },
    async () => {
      respond({ message: CAUSE }, 500);

      const result = await requestChannelDeletion(SESSION_ID);

      expect(result).toMatchObject({
        success: false,
        error: { message: 'チャンネルの削除を頼めませんでした' },
      });
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(CAUSE),
      );
    },
  );

  it('チャンネルが既に無ければ、成功として扱う', async () => {
    respond({ code: 'PT404', message: 'Channels are not created' }, 404);

    expect(await requestChannelDeletion(SESSION_ID)).toEqual(ok(undefined));
    expect(logError).not.toHaveBeenCalled();
  });
});
