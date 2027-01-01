import { ulid } from 'ulid';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateSessionRecapAction } from '../../history/[id]/actions';
import { updateSessionRecap } from '../../history/[id]/adapter';
import { cancelSession } from '../../participantAdapter';
import {
  cancelSessionAction,
  completeSessionAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  upsertLinkAction,
} from '../actions';
import {
  completeSession,
  updateCharacterSheetUrl,
  updateSessionBasicInfo,
  updateSessionMemo,
  upsertSessionLink,
} from '../adapter';

import { ok } from '@/types/result';

import type { SessionRecapValues } from '../../history/[id]/schema';
import type { SessionBasicInfoValues, SessionLinkValues } from '../schema';

vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: async () => ok('host-1'),
}));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  // 今のシナリオの読み取りと、キャラシの本人の確認に答える
  createDbClient: async () => {
    const query = {
      from: () => query,
      select: () => query,
      eq: () => query,
      neq: () => query,
      maybeSingle: async () => ({
        data: { scenario_id: null, user_id: 'host-1' },
        error: null,
      }),
    };
    return query;
  },
}));
vi.mock('../../participantAdapter', () => ({
  cancelSession: vi.fn(),
  isSessionManager: async () => true,
}));
vi.mock('../../history/[id]/adapter', () => ({ updateSessionRecap: vi.fn() }));
vi.mock('../adapter', () => ({
  completeSession: vi.fn(),
  getSessionPhase: async () => ok('IN_PROGRESS'),
  updateCharacterSheetUrl: vi.fn(),
  updateSessionBasicInfo: vi.fn(),
  updateSessionMemo: vi.fn(),
  upsertSessionLink: vi.fn(),
}));

const id = 'session-1';
const updatedAt = '2026-11-28T09:00:00.000Z';

const saves = [
  cancelSession,
  completeSession,
  updateCharacterSheetUrl,
  updateSessionBasicInfo,
  updateSessionMemo,
  updateSessionRecap,
  upsertSessionLink,
];

beforeEach(() => {
  for (const save of saves) vi.mocked(save).mockReset();
  vi.mocked(cancelSession).mockResolvedValue(
    ok({ gameSessionId: id, sessionPhase: 'CANCELLED' }),
  );
  vi.mocked(completeSession).mockResolvedValue(ok(undefined));
  vi.mocked(updateCharacterSheetUrl).mockResolvedValue(ok(undefined));
  vi.mocked(updateSessionBasicInfo).mockResolvedValue(ok(undefined));
  vi.mocked(updateSessionMemo).mockResolvedValue(ok(undefined));
  vi.mocked(updateSessionRecap).mockResolvedValue(ok(undefined));
  vi.mocked(upsertSessionLink).mockResolvedValue(ok(undefined));
});

const savedCount = () =>
  saves.reduce((sum, save) => sum + vi.mocked(save).mock.calls.length, 0);

/** 受け付ける値は1回だけ保存し、受け付けない値は文を返して何も保存しないことを確かめる。 */
const expectLimit = async <Value>(
  run: (value: Value) => Promise<{ success: boolean }>,
  { accepted, rejected }: { accepted: Value[]; rejected: [Value, string][] },
) => {
  for (const [index, value] of accepted.entries()) {
    expect(await run(value)).toMatchObject({ success: true });
    expect(savedCount()).toBe(index + 1);
  }
  for (const [value, message] of rejected) {
    expect(await run(value)).toEqual({ success: false, error: { message } });
    expect(savedCount()).toBe(accepted.length);
  }
};

const saveInfo = (changed: Partial<SessionBasicInfoValues>) =>
  updateBasicInfoAction(id, updatedAt, {
    sessionName: 'テストセッション',
    sessionDescription: '参加者を募集します',
    maxParticipantCount: 4,
    isBeginnerFriendly: true,
    scenarioId: null,
    visibility: 'PUBLIC',
    ...changed,
  });
const saveLink = (changed: Partial<SessionLinkValues>) =>
  upsertLinkAction(
    id,
    {
      linkType: 'OTHER',
      url: 'https://example.com/',
      label: '資料',
      ...changed,
    },
    ulid(),
  );

describe('セッション詳細の保存で、サーバーが受け付ける入力の範囲', () => {
  it(
    'セッション名は1〜100文字だけを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-name'] } },
    () =>
      expectLimit((sessionName: string) => saveInfo({ sessionName }), {
        accepted: ['あ', 'あ'.repeat(100)],
        rejected: [
          ['', 'セッション名を入力してください'],
          ['あ'.repeat(101), 'セッション名は100文字以内で入力してください'],
        ],
      }),
  );

  it(
    '募集文は1〜500文字だけを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-description'] } },
    () =>
      expectLimit(
        (sessionDescription: string) => saveInfo({ sessionDescription }),
        {
          accepted: ['あ', 'あ'.repeat(500)],
          rejected: [
            ['', '募集文を入力してください'],
            ['あ'.repeat(501), '募集文は500文字以内で入力してください'],
          ],
        },
      ),
  );

  it(
    '参加上限数は0〜20の整数だけを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-max'] } },
    () =>
      expectLimit(
        (maxParticipantCount: number) => saveInfo({ maxParticipantCount }),
        {
          accepted: [0, 20],
          rejected: [
            [-1, '参加上限は1人以上で入力してください'],
            [21, '参加上限は20人以下で入力してください'],
            [1.5, '参加上限は整数で入力してください'],
          ],
        },
      ),
  );

  it(
    'リンクのラベルは100文字までを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-link-label'] } },
    () =>
      expectLimit((label: string) => saveLink({ label }), {
        accepted: ['あ'.repeat(100)],
        rejected: [['あ'.repeat(101), 'ラベルは100文字以内で入力してください']],
      }),
  );

  it(
    'GMメモは2000文字までを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-memo'] } },
    () =>
      expectLimit((memo: string) => updateMemoAction(id, memo), {
        accepted: ['', 'あ'.repeat(2000)],
        rejected: [['あ'.repeat(2001), 'メモは2000文字以内で入力してください']],
      }),
  );

  it(
    '取り消しの理由は500文字までを受け付ける',
    { meta: { criteria: ['sessions.detail.input.limit-cancel-reason'] } },
    () =>
      expectLimit((reason: string) => cancelSessionAction(id, { reason }), {
        accepted: ['', 'あ'.repeat(500)],
        rejected: [
          ['あ'.repeat(501), '取り消し理由は500文字以内で入力してください'],
        ],
      }),
  );

  const expectRecapLimit = async (
    name: keyof SessionRecapValues,
    limit: number,
    message: string,
  ) => {
    for (const save of [
      (recap: SessionRecapValues) =>
        completeSessionAction(id, updatedAt, recap),
      (recap: SessionRecapValues) => updateSessionRecapAction(id, recap),
    ]) {
      for (const mock of saves) vi.mocked(mock).mockClear();
      await expectLimit(
        (text: string) => save({ result: '', body: '', [name]: text }),
        {
          accepted: ['', 'あ'.repeat(limit)],
          rejected: [['あ'.repeat(limit + 1), message]],
        },
      );
    }
  };

  it(
    '結果は、完了にするときもあとから直すときも30文字までを受け付ける',
    { meta: { criteria: ['sessions.recap.input.limit-result'] } },
    () => expectRecapLimit('result', 30, '結果は30文字以内で入力してください'),
  );

  it(
    '振り返りは、完了にするときもあとから直すときも2000文字までを受け付ける',
    { meta: { criteria: ['sessions.recap.input.limit-body'] } },
    () =>
      expectRecapLimit(
        'body',
        2000,
        '振り返りは2000文字以内で入力してください',
      ),
  );

  it(
    '結果と振り返りは前後の空白を除いて残し、空白だけなら書かれていない扱いにする',
    { meta: { criteria: ['sessions.recap.input.trim'] } },
    async () => {
      await updateSessionRecapAction(id, {
        result: ' 全員生還 ',
        body: ' \n ',
      });
      expect(updateSessionRecap).toHaveBeenCalledExactlyOnceWith(id, {
        result: '全員生還',
        body: '',
      });
    },
  );

  it(
    'リンクとキャラシの URL は http:// か https:// で始まるものだけを受け付ける',
    { meta: { criteria: ['sessions.detail.input.url-scheme'] } },
    async () => {
      for (const save of [
        (url: string) => saveLink({ url }),
        (url: string) => updateCharacterSheetAction(id, url),
      ]) {
        for (const mock of saves) vi.mocked(mock).mockClear();
        await expectLimit(save, {
          accepted: ['http://example.com/', 'https://example.com/a?b=c'],
          rejected: [
            [
              'ftp://example.com/',
              'http:// または https:// で始まるURLを入力してください',
            ],
            [
              'mailto:gm@example.com',
              'http:// または https:// で始まるURLを入力してください',
            ],
            [
              'javascript:void(0)',
              'http:// または https:// で始まるURLを入力してください',
            ],
            [
              'data:text/plain,a',
              'http:// または https:// で始まるURLを入力してください',
            ],
            ['example.com', '有効なURLを入力してください'],
          ],
        });
      }
    },
  );
});
