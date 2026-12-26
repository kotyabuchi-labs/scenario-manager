import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rejectAllApplicationsAction } from '../actions';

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

const SESSION_ID = '01K00000000000000000000001';
const MANAGER_ID = '01J00000000000000000000009';
const RPC = '/rpc/reject_pending_applications';
const CAUSE = 'connection to 10.0.0.5 failed';
const FAILED = err({ message: '申請の一括拒否に失敗しました' });
const MANAGED = [{ keeper_id: null, created_by_id: MANAGER_ID }];

const failure = () => Response.json({ message: CAUSE }, { status: 500 });

/** 主催者の確認と拒否の関数に、決まった応答を返す DB につなぐ。呼ばれたパスを返す。 */
const connect = (respond: { session: () => Response; rpc: () => Response }) => {
  const paths: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input) => {
          const { pathname } = new URL(String(input));
          paths.push(pathname.replace('/rest/v1', ''));
          return pathname.endsWith(RPC) ? respond.rpc() : respond.session();
        },
      },
    }),
  );
  return paths;
};

const reject = () => rejectAllApplicationsAction(SESSION_ID, { reason: '' });

describe('一括拒否を完了できないとき', () => {
  beforeEach(() => {
    logError.mockClear();
    vi.mocked(revalidatePath).mockClear();
    vi.mocked(getCurrentUserId).mockResolvedValue(ok(MANAGER_ID));
  });

  it(
    '利用者を確認できない理由をそのまま返し、拒否の関数を呼ばない',
    { meta: { commonEvidence: ['applications-bulk-reject-viewer'] } },
    async () => {
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const paths = connect({
          session: () => Response.json(MANAGED),
          rpc: () => Response.json(1),
        });
        const viewer = err({ reason, message: `理由 ${reason}` });
        vi.mocked(getCurrentUserId).mockResolvedValue(viewer);

        expect(await reject()).toEqual(viewer);
        expect(paths).toEqual([]);
      }
    },
  );

  it(
    '主催者かどうかを確認できなければ、拒否の関数を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['applications-bulk-reject-manager-check'] } },
    async () => {
      const paths = connect({
        session: failure,
        rpc: () => Response.json(1),
      });

      expect(await reject()).toEqual(FAILED);
      expect(paths).toEqual(['/game_sessions']);
      expect(logError).toHaveBeenCalledWith(
        `isSessionManager DBエラー: ${CAUSE}`,
      );
    },
  );

  it(
    '拒否の関数の失敗や件数の無い応答を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'applications-bulk-reject-write-failure',
          'reject-pending-applications-failure',
        ],
      },
    },
    async () => {
      for (const { rpc, cause } of [
        { rpc: failure, cause: CAUSE },
        {
          rpc: () => Response.json(null),
          cause: '拒否した件数を読めませんでした',
        },
      ]) {
        logError.mockClear();
        const paths = connect({ session: () => Response.json(MANAGED), rpc });

        expect(await reject()).toEqual(FAILED);
        expect(paths).toEqual(['/game_sessions', RPC]);
        expect(revalidatePath).not.toHaveBeenCalled();
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          `参加申請の一括拒否エラー: Error: ${cause}`,
        );
      }
    },
  );
});
