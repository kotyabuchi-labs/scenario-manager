import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addParticipantAction,
  removeParticipantAction,
  rescheduleSessionAction,
} from '../actions';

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
const PARTICIPANT_ID = '01J00000000000000000000008';
const CAUSE = 'connection to 10.0.0.5 failed';
const MANAGED = [{ keeper_id: null, created_by_id: MANAGER_ID }];

const failure = () => Response.json({ message: CAUSE }, { status: 500 });

/** 主催者の確認と DB の関数に、決まった応答を返す DB につなぐ。呼ばれたパスを返す。 */
const connect = (respond: { session: () => Response; rpc: () => Response }) => {
  const paths: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input) => {
          const { pathname } = new URL(String(input));
          paths.push(pathname.replace('/rest/v1', ''));
          return pathname.includes('/rpc/') ? respond.rpc() : respond.session();
        },
      },
    }),
  );
  return paths;
};

const add = {
  run: () =>
    addParticipantAction(SESSION_ID, {
      userId: PARTICIPANT_ID,
      participantType: 'PLAYER',
    }),
  rpc: '/rpc/add_session_participant',
  done: 'ADDED',
  failed: err({ message: '参加者を追加できませんでした' }),
  log: '参加者を加える処理のエラー',
  unreadable: '参加者を加えた結果を読めませんでした: null',
};
const remove = {
  run: () =>
    removeParticipantAction(SESSION_ID, PARTICIPANT_ID, { message: '' }),
  rpc: '/rpc/remove_session_participant',
  done: true,
  failed: err({ message: '参加者を外せませんでした' }),
  log: '参加者を外す処理のエラー',
  unreadable: '参加者を外した結果を読めませんでした',
};

// 結果の値を返さない関数なので、読めない応答は無い
const reschedule = {
  run: () =>
    rescheduleSessionAction(SESSION_ID, { keptTimeBlockIds: [], message: '' }),
  rpc: '/rpc/reschedule_session',
  done: null,
  failed: err({ message: '日程の再調整を始められませんでした' }),
  log: '日程の再調整のエラー',
  unreadable: null,
};

type Operation = typeof add | typeof remove | typeof reschedule;

const expectViewerReason = async ({ run, done }: Operation) => {
  for (const reason of [
    'unauthenticated',
    'unregistered',
    'unavailable',
  ] as const) {
    const paths = connect({
      session: () => Response.json(MANAGED),
      rpc: () => Response.json(done),
    });
    const viewer = err({ reason, message: `理由 ${reason}` });
    vi.mocked(getCurrentUserId).mockResolvedValue(viewer);

    expect(await run()).toEqual(viewer);
    expect(paths).toEqual([]);
  }
};

const expectManagerCheck = async ({ run, done, failed }: Operation) => {
  const paths = connect({
    session: failure,
    rpc: () => Response.json(done),
  });

  expect(await run()).toEqual(failed);
  expect(paths).toEqual(['/game_sessions']);
  expect(logError).toHaveBeenCalledWith(`isSessionManager DBエラー: ${CAUSE}`);
};

const expectWriteFailure = async ({
  run,
  rpc: path,
  failed,
  log,
  unreadable,
}: Operation) => {
  for (const { rpc, cause } of [
    { rpc: failure, cause: CAUSE },
    ...(isNil(unreadable)
      ? []
      : [{ rpc: () => Response.json(null), cause: unreadable }]),
  ]) {
    logError.mockClear();
    const paths = connect({ session: () => Response.json(MANAGED), rpc });

    expect(await run()).toEqual(failed);
    expect(paths).toEqual(['/game_sessions', path]);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledExactlyOnceWith(`${log}: Error: ${cause}`);
  }
};

beforeEach(() => {
  logError.mockClear();
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(MANAGER_ID));
});

describe('参加者を加えられないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-add-participant-viewer'] } },
    () => expectViewerReason(add),
  );

  it(
    '主催者かどうかを確認できなければ、DB の関数を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-add-participant-manager-check'] } },
    () => expectManagerCheck(add),
  );

  it(
    'DB の関数の失敗と読めない応答を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-add-participant-write-failure',
          'add-session-participant-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(add),
  );
});

describe('参加者を外せないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-remove-participant-viewer'] } },
    () => expectViewerReason(remove),
  );

  it(
    '主催者かどうかを確認できなければ、DB の関数を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-remove-participant-manager-check'] } },
    () => expectManagerCheck(remove),
  );

  it(
    'DB の関数の失敗と読めない応答を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-remove-participant-write-failure',
          'remove-session-participant-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(remove),
  );
});

describe('日程の再調整を始められないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-reschedule-viewer'] } },
    () => expectViewerReason(reschedule),
  );

  it(
    '主催者かどうかを確認できなければ、DB の関数を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-reschedule-manager-check'] } },
    () => expectManagerCheck(reschedule),
  );

  it(
    'DB の関数の失敗を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-reschedule-write-failure',
          'reschedule-session-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(reschedule),
  );
});
