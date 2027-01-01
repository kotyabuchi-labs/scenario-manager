import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateSessionRecapAction } from '../actions';
import { getSessionRecap } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { getCurrentUserId, isSessionManager, logError, revalidatePath } =
  vi.hoisted(() => ({
    getCurrentUserId: vi.fn(),
    isSessionManager: vi.fn(),
    logError: vi.fn(),
    revalidatePath: vi.fn(),
  }));

vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('../../../participantAdapter', () => ({ isSessionManager }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01HSESS10N0000000000000001';
const CAUSE = 'connection to 10.0.0.5 failed';

const connect = (respond: () => Response) =>
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: { fetch: async () => respond() },
    }),
  );

const save = () =>
  updateSessionRecapAction(SESSION_ID, { result: '全員生還', body: '' });

describe('振り返りの読み書き', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUserId.mockResolvedValue(ok('host-1'));
    isSessionManager.mockResolvedValue(true);
  });

  it(
    '振り返りを読み出せないと、書かれていないこととして返さず、原因を記録して失敗にする',
    { meta: { commonEvidence: ['session-recap-read-failure'] } },
    async () => {
      connect(() => Response.json({ message: CAUSE }, { status: 500 }));

      expect(await getSessionRecap(SESSION_ID)).toEqual(
        err(new Error('振り返りを取得できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        `振り返りの取得エラー（sessionId: ${SESSION_ID}）: ${CAUSE}`,
      );
    },
  );

  it(
    '保存に失敗すると、DB の文言を画面に出さずに原因を記録し、画面を読み直さない',
    { meta: { commonEvidence: ['session-recap-save-failure'] } },
    async () => {
      connect(() => Response.json({ message: CAUSE }, { status: 500 }));
      expect(await save()).toEqual(
        err({ message: '振り返りを保存できませんでした' }),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(CAUSE),
      );

      // 完了していないセッションでは、変わる行が無い
      connect(() => Response.json([]));
      expect(await save()).toEqual(
        err({ message: '今の状態ではこの操作はできません' }),
      );
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it(
    '利用者を確認できない理由はそのまま返し、主催者かを確かめられないときは保存せずに原因を記録する',
    { meta: { commonEvidence: ['session-recap-save-viewer'] } },
    async () => {
      for (const reason of ['unauthenticated', 'unregistered', 'unavailable']) {
        const failure = { reason, message: `${reason}の文言` };
        getCurrentUserId.mockResolvedValueOnce(err(failure));
        expect(await save()).toEqual(err(failure));
      }
      expect(isSessionManager).not.toHaveBeenCalled();

      isSessionManager.mockRejectedValueOnce(new Error(CAUSE));
      expect(await save()).toEqual(
        err({ message: '振り返りを保存できませんでした' }),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(CAUSE),
      );
      expect(createDbClient).not.toHaveBeenCalled();
    },
  );
});
