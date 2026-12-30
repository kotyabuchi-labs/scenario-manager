import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';

import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const CAUSE = 'connection to 10.0.0.5 failed';

/** 届いた要求を記録し、決まった応答を返す DB につなぐ。 */
const connect = (respond: () => Response) => {
  const methods: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (_input, init) => {
          methods.push(init?.method ?? 'GET');
          return respond();
        },
      },
    }),
  );
  return methods;
};

const saveKind = (enabled: boolean) =>
  updateDiscordDmKind({ kind: 'SESSION_DAY_BEFORE', enabled });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(
    ok('01J00000000000000000000009'),
  );
});

describe('DM通知の設定の保存の失敗', () => {
  it(
    '利用者を確認できなければ、保存せずにその理由を返す',
    { meta: { commonEvidence: ['settings-dm-kind-viewer'] } },
    async () => {
      const methods = connect(() => Response.json(null));
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const failure = err({ reason, message: `理由 ${reason}` });
        vi.mocked(getCurrentUserId).mockResolvedValue(failure);

        expect(await updateDiscordDmPreference(true)).toEqual(failure);
        expect(await saveKind(true)).toEqual(failure);
        expect(await saveKind(false)).toEqual(failure);
      }
      expect(methods).toEqual([]);
    },
  );

  it(
    '種類の設定を書き込めなければ、原因をログにだけ残し、決まった文言を返す',
    { meta: { commonEvidence: ['settings-dm-kind-write-failure'] } },
    async () => {
      const methods = connect(() =>
        Response.json({ message: CAUSE }, { status: 500 }),
      );

      for (const enabled of [false, true]) {
        logError.mockClear();
        expect(await saveKind(enabled)).toEqual(
          err({
            message: '通知の設定を保存できませんでした。もう一度お試しください',
          }),
        );
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          `Discord DM通知の種類の設定を保存できませんでした: Error: ${CAUSE}`,
        );
      }
      expect(methods).toEqual(['POST', 'DELETE']);
    },
  );
});
