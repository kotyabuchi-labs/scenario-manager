import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addParticipantAction,
  cancelSessionAction,
  removeParticipantAction,
  requestChannelDeletionAction,
  rescheduleSessionAction,
  savePlayerSlotsAction,
  updateSessionChannelTemplateAction,
} from '../actions';
import {
  getInviteCandidatesAction,
  inviteToSessionAction,
} from '../invite/actions';

import { getCurrentUserId } from '@/lib/currentUser';
import { startChannelDeletion } from '@/lib/discordBot';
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
vi.mock('@/lib/discordBot', () => ({ startChannelDeletion: vi.fn() }));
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
const MANAGED = [{ manager_ids: [MANAGER_ID] }];

const failure = () => Response.json({ message: CAUSE }, { status: 500 });

/** 主催者の確認と DB の関数に、決まった応答を返す DB につなぐ。呼ばれたパスを返す。 */
const connect = (respond: {
  session: (pathname: string) => Response;
  rpc: () => Response;
}) => {
  const paths: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input) => {
          const { pathname } = new URL(String(input));
          paths.push(pathname.replace('/rest/v1', ''));
          return pathname.includes('/rpc/')
            ? respond.rpc()
            : respond.session(pathname);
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

const invite = {
  run: () => inviteToSessionAction(SESSION_ID, { userIds: [PARTICIPANT_ID] }),
  rpc: '/rpc/invite_to_session',
  done: 1,
  failed: err({ message: '招待を送れませんでした' }),
  log: '招待を送る処理のエラー',
  unreadable: '招待した人数を読めませんでした',
};

// 進行役かどうかも DB の関数が確かめるので、先に主催者を読まない
const slots = {
  run: () =>
    savePlayerSlotsAction(SESSION_ID, {
      base: [],
      slots: [{ userId: PARTICIPANT_ID, slot: 2 }],
    }),
  rpc: '/rpc/save_session_player_slots',
  done: null,
  failed: err({ message: 'PC番号を保存できませんでした' }),
  log: 'PC番号の保存のエラー',
  unreadable: null,
};

const channelTemplate = {
  run: () => updateSessionChannelTemplateAction(SESSION_ID, 'simple'),
  rpc: '/rpc/set_session_channel_template',
  done: null,
  failed: err({ message: 'チャンネル構成を変更できませんでした' }),
  log: 'チャンネル構成の変更のエラー',
  unreadable: null,
};

const channelDeletion = {
  run: () => requestChannelDeletionAction(SESSION_ID),
  rpc: '/rpc/request_session_channel_deletion',
  done: null,
  failed: err({
    message: 'チャンネルを削除できませんでした',
  }),
  log: `チャンネルの削除の依頼のエラー（sessionId: ${SESSION_ID}）`,
  unreadable: null,
};

type Operation =
  | typeof add
  | typeof remove
  | typeof reschedule
  | typeof invite
  | typeof slots
  | typeof channelTemplate
  | typeof channelDeletion;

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
    expect(paths.filter((called) => called !== '/game_sessions')).toEqual([
      path,
    ]);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledExactlyOnceWith(`${log}: Error: ${cause}`);
  }
};

/** 開いているあいだに変わっていたときの SQLSTATE ごとに案内を分け、いまの内容を画面に届ける */
const expectReasons = async (
  { run, failed }: Operation,
  codes: readonly string[],
) => {
  const messages: string[] = [];
  for (const code of codes) {
    vi.mocked(revalidatePath).mockClear();
    connect({
      session: failure,
      rpc: () => Response.json({ code, message: CAUSE }, { status: 400 }),
    });
    const result = await run();
    if (result.success) throw new Error('保存できたことになっています');
    messages.push(result.error.message);
    expect(revalidatePath).toHaveBeenCalled();
  }
  expect(new Set(messages).size).toBe(codes.length);
  expect(messages.join()).not.toContain(CAUSE);
  expect(messages.map((message) => err({ message }))).not.toContainEqual(
    failed,
  );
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

describe('PC 番号を保存できないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-player-slots-viewer'] } },
    () => expectViewerReason(slots),
  );

  it(
    'DB の関数の失敗を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-player-slots-write-failure',
          'save-session-player-slots-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(slots),
  );

  it(
    '開いているあいだに変わっていた理由ごとに案内を分け、いまの番号を画面に届ける',
    { meta: { commonEvidence: ['session-player-slots-reason'] } },
    () => expectReasons(slots, ['42501', 'PT409', '22023']),
  );
});

describe('チャンネル構成を変更できないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-channel-template-viewer'] } },
    () => expectViewerReason(channelTemplate),
  );

  it(
    'DB の関数の失敗を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-channel-template-write-failure',
          'set-session-channel-template-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(channelTemplate),
  );

  it(
    '開いているあいだに変わっていた理由ごとに案内を分け、いまの構成を画面に届ける',
    { meta: { commonEvidence: ['session-channel-template-reason'] } },
    () => expectReasons(channelTemplate, ['42501', 'PT404', 'PT409']),
  );

  it('テンプレートの ID でない値は、DB の関数を呼ばずに断る', async () => {
    const paths = connect({
      session: failure,
      rpc: () => Response.json(null),
    });
    for (const templateId of ['', 'unknown', `${SESSION_ID}0`])
      expect(
        await updateSessionChannelTemplateAction(SESSION_ID, templateId),
      ).toEqual(channelTemplate.failed);
    expect(paths).toEqual([]);
  });
});

describe('チャンネルの削除を頼めないとき', () => {
  beforeEach(() => {
    vi.mocked(startChannelDeletion).mockClear();
  });

  it(
    '利用者を確認できない理由をそのまま返し、DB の関数も Bot も呼ばない',
    { meta: { commonEvidence: ['session-channel-deletion-viewer'] } },
    async () => {
      await expectViewerReason(channelDeletion);
      expect(startChannelDeletion).not.toHaveBeenCalled();
    },
  );

  it(
    'DB の関数の失敗を成功にせず、Bot を呼ばず、内部の文言を出さずに原因を記録する',
    { meta: { commonEvidence: ['session-channel-deletion-write-failure'] } },
    async () => {
      await expectWriteFailure(channelDeletion);
      expect(startChannelDeletion).not.toHaveBeenCalled();
    },
  );

  it(
    '開いているあいだに主催者でなくなっていたら、権限が無いことを伝え、Bot を呼ばない',
    { meta: { commonEvidence: ['session-channel-deletion-reason'] } },
    async () => {
      await expectReasons(channelDeletion, ['42501']);
      expect(startChannelDeletion).not.toHaveBeenCalled();
    },
  );

  it('頼めたら、すぐに Bot に始めさせ、いまの状態を画面に届ける', async () => {
    connect({ session: failure, rpc: () => Response.json(null) });
    expect(await channelDeletion.run()).toEqual(ok(undefined));
    expect(startChannelDeletion).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(revalidatePath).toHaveBeenCalled();
  });
});

describe('招待を送れないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、DB の関数を呼ばない',
    { meta: { commonEvidence: ['session-invite-viewer'] } },
    () => expectViewerReason(invite),
  );

  it(
    '主催者かどうかを確認できなければ、DB の関数を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-invite-manager-check'] } },
    () => expectManagerCheck(invite),
  );

  it(
    'DB の関数の失敗と読めない応答を成功にせず、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-invite-write-failure',
          'invite-to-session-rpc-failure',
        ],
      },
    },
    () => expectWriteFailure(invite),
  );
});

describe('招待の候補を読めないとき', () => {
  const FAILED = 'フォロー中の人を読み込めませんでした';
  const run = () => getInviteCandidatesAction(SESSION_ID);

  it(
    '利用者を確認できない理由ごとに案内を分け、招待済みの人を読まない',
    { meta: { commonEvidence: ['session-invite-candidates-viewer'] } },
    async () => {
      const messages: unknown[] = [];
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const paths = connect({
          session: () => Response.json(MANAGED),
          rpc: () => Response.json([]),
        });
        vi.mocked(getCurrentUserId).mockResolvedValue(
          err({ reason, message: `理由 ${reason}` }),
        );
        const result = await run();
        expect(result).toMatchObject({ success: false });
        messages.push(!result.success && result.error.message);
        expect(paths).toEqual([]);
      }
      expect(new Set(messages).size).toBe(3);
    },
  );

  it(
    '主催者かどうか・フォロー中の人・招待済みの人を読めなければ、空の候補ではなく失敗を返し、内部の文言を出さずに原因を記録する',
    {
      meta: {
        commonEvidence: [
          'session-invite-candidates-failure',
          'session-invited-user-ids-rpc-failure',
        ],
      },
    },
    async () => {
      const invited = () => Response.json([]);
      const tables = (follows: () => Response) => (pathname: string) =>
        pathname.endsWith('/user_follows') ? follows() : Response.json(MANAGED);
      for (const { log, ...respond } of [
        { session: failure, rpc: invited, log: CAUSE },
        {
          session: tables(failure),
          rpc: invited,
          log: 'フォロー中を取得できませんでした',
        },
        { session: tables(() => Response.json([])), rpc: failure, log: CAUSE },
      ]) {
        logError.mockClear();
        connect(respond);
        expect(await run()).toEqual(err({ message: FAILED }));
        expect(logError).toHaveBeenCalledWith(expect.stringContaining(log));
      }
    },
  );
});

it('主催者でない人のセッションの取り消しは、送り直しでも受け付けず、セッションを変えない', async () => {
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(PARTICIPANT_ID));
  const paths = connect({
    session: () => Response.json(MANAGED),
    rpc: failure,
  });

  expect(
    await cancelSessionAction(SESSION_ID, { reason: '急用のため' }, true),
  ).toEqual(err({ message: 'この操作を行う権限がありません' }));
  // 主催者の確認のほかは、読み書きしない
  expect(paths).toEqual(['/game_sessions']);
});
