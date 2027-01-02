import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getChannelProgressAction } from '../actions';
import { getSessionDetail } from '../adapter';
import { getApplications } from '../applications/adapter';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';

import { createDbClient } from '@/lib/supabase/server';
import { err } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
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

const SESSION_ID = '01HSESS10N0000000000000001';
const CAUSE = 'connection to 10.0.0.5 failed';
const SESSION = {
  game_session_id: SESSION_ID,
  creator: { user_id: 'creator', user_name: 'creator' },
  keeper: null,
  scenarios: null,
  session_participants: [],
  session_links: [],
};

/** 指定した DB の関数だけが失敗する DB につなぐ。 */
const connectWithFailingRpc = (rpc: string) =>
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input) => {
          const { pathname } = new URL(String(input));
          if (pathname.endsWith(`/rpc/${rpc}`))
            return Response.json({ message: CAUSE }, { status: 500 });
          return Response.json(
            pathname.endsWith('/game_sessions') ? [SESSION] : [],
          );
        },
      },
    }),
  );

describe('主催者・本人だけの値を読み出せないとき', () => {
  beforeEach(() => logError.mockClear());

  it(
    'GMメモを読み出せないと、メモが無いこととして返さず、原因を記録して失敗にする',
    { meta: { commonEvidence: ['session-manager-notes-failure'] } },
    async () => {
      connectWithFailingRpc('get_session_manager_notes');

      expect(await getSessionDetail(SESSION_ID, true)).toEqual(
        err(new Error('セッションの情報を取得できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        `主催者・本人だけの値の取得エラー（sessionId: ${SESSION_ID}）: ${CAUSE}`,
      );
    },
  );

  it(
    'キャラシの URL と一言メッセージを読み出せないと、未登録として返さず、原因を記録して失敗にする',
    {
      meta: { commonEvidence: ['session-participant-private-fields-failure'] },
    },
    async () => {
      connectWithFailingRpc('get_session_participant_private_fields');

      expect(await getSessionDetail(SESSION_ID, true)).toEqual(
        err(new Error('セッションの情報を取得できませんでした')),
      );
      expect(await getApplications(SESSION_ID)).toEqual(
        err(new Error('申請の一言メッセージを取得できませんでした')),
      );
      expect(logError.mock.calls).toEqual([
        [
          `主催者・本人だけの値の取得エラー（sessionId: ${SESSION_ID}）: ${CAUSE}`,
        ],
        [
          `申請の一言メッセージ取得エラー（sessionId: ${SESSION_ID}）: ${CAUSE}`,
        ],
      ]);
    },
  );

  it(
    'チャンネル構成を読み出せないと、標準が選ばれていることにせず、原因を記録して失敗にする',
    { meta: { commonEvidence: ['session-channel-template-read-failure'] } },
    async () => {
      connectWithFailingRpc('get_session_channel_template');

      expect(await getSessionChannelTemplate(SESSION_ID)).toEqual(
        err(new Error('チャンネル構成を取得できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        `セッションのチャンネル構成の取得エラー（sessionId: ${SESSION_ID}）: Error: ${CAUSE}`,
      );
    },
  );

  it(
    '作成・削除の進み具合を読み出せないと、終わったことにせず、原因を記録して失敗にする',
    { meta: { commonEvidence: ['session-channel-deletion-read-failure'] } },
    async () => {
      connectWithFailingRpc('get_session_channel_template');

      expect(await getChannelProgressAction(SESSION_ID)).toEqual(
        err(new Error('チャンネル構成を取得できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        `セッションのチャンネル構成の取得エラー（sessionId: ${SESSION_ID}）: Error: ${CAUSE}`,
      );
    },
  );

  it('ログインしていないときは、関数を呼ばずに詳細を返す', async () => {
    connectWithFailingRpc('get_session_manager_notes');

    const result = await getSessionDetail(SESSION_ID, false);

    expect(result.success && result.data.sessionMemo).toBeNull();
    expect(logError).not.toHaveBeenCalled();
  });
});
