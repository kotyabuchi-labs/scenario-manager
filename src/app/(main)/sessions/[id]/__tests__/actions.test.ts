import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  completeSessionAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateSessionPhaseAction,
} from '../actions';

import { ok } from '@/types/result';

import type { SessionBasicInfoValues } from '../schema';

const { from, getCurrentUserId, revalidateSession } = vi.hoisted(() => ({
  from: vi.fn(),
  getCurrentUserId: vi.fn(),
  revalidateSession: vi.fn(),
}));

vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('@/lib/supabase/server', () => ({
  createDbClient: async () => ({ from }),
}));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession,
}));

describe('updateBasicInfoAction', () => {
  const sessionId = 'session-1';
  const updatedAt = '2026-11-28T09:00:00.000Z';
  const info: SessionBasicInfoValues = {
    sessionName: 'テストセッション',
    sessionDescription: '参加者を募集します',
    maxParticipantCount: 4,
    isBeginnerFriendly: true,
    scenarioId: null,
    visibility: 'FOLLOWERS_ONLY',
  };
  const update = vi.fn();
  const updateEq = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('host-1'));
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: { keeper_id: 'gm-1', created_by_id: 'host-1' },
        error: null,
      })
      .mockResolvedValueOnce({ data: { scenario_id: null }, error: null })
      .mockResolvedValueOnce({
        data: { max_participant_count: 4, remaining_seat_count: 2 },
        error: null,
      });
    const select = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({ maybeSingle }),
    });
    updateEq.mockReturnValue({
      eq: updateEq,
      select: vi.fn().mockResolvedValue({
        data: [{ game_session_id: sessionId }],
        error: null,
      }),
    });
    update.mockReturnValue({ eq: updateEq });
    from.mockReturnValue({ select, update });
  });

  it.each([
    'FOLLOWERS_ONLY',
    'PUBLIC',
  ] as const)('主催者は基本情報と公開範囲 %s を同じ更新で保存できる', async (visibility) => {
    const result = await updateBasicInfoAction(sessionId, updatedAt, {
      ...info,
      visibility,
    });

    expect(result.success).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      session_name: info.sessionName,
      session_description: info.sessionDescription,
      max_participant_count: info.maxParticipantCount,
      remaining_seat_count: 2,
      is_beginner_friendly: info.isBeginnerFriendly,
      scenario_id: info.scenarioId,
      visibility,
    });
    expect(updateEq).toHaveBeenCalledWith('updated_at', updatedAt);
    expect(revalidateSession).toHaveBeenCalledWith(sessionId);
  });

  it('管理権限のない利用者は公開範囲を更新できない', async () => {
    getCurrentUserId.mockResolvedValue(ok('participant-1'));

    const result = await updateBasicInfoAction(sessionId, updatedAt, info);

    expect(result).toEqual({
      success: false,
      error: { message: 'この操作を行う権限がありません' },
    });
    expect(update).not.toHaveBeenCalled();
    expect(revalidateSession).not.toHaveBeenCalled();
  });

  it('DB の文言は画面に渡さず、決まった文に替える', async () => {
    updateEq.mockReturnValue({
      eq: updateEq,
      select: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'secret detail' },
      }),
    });

    await expect(
      updateBasicInfoAction(sessionId, updatedAt, info),
    ).resolves.toEqual({
      success: false,
      error: { message: '基本情報の更新に失敗しました' },
    });
    expect(revalidateSession).not.toHaveBeenCalled();
  });

  it('シナリオの変更でフェーズを読めなかったら、セッションが無いとは伝えない', async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: { keeper_id: 'gm-1', created_by_id: 'host-1' },
        error: null,
      })
      .mockResolvedValueOnce({ data: { scenario_id: null }, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'secret detail' },
      });
    from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      update,
    });

    await expect(
      updateBasicInfoAction(sessionId, updatedAt, {
        ...info,
        scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      }),
    ).resolves.toEqual({
      success: false,
      error: { message: '基本情報の更新に失敗しました' },
    });
    expect(update).not.toHaveBeenCalled();
  });
});

describe('updateSessionPhaseAction', () => {
  it(
    '今のフェーズから移れないときは、フェーズの内部の名前を出さずに断る',
    { meta: { criteria: ['sessions.detail.error.transition-message'] } },
    async () => {
      vi.resetAllMocks();
      getCurrentUserId.mockResolvedValue(ok('host-1'));
      const maybeSingle = vi.fn().mockResolvedValue({
        data: { created_by_id: 'host-1', session_phase: 'RECRUITING' },
        error: null,
      });
      from.mockReturnValue({
        select: () => ({ eq: () => ({ maybeSingle }) }),
      });

      await expect(
        updateSessionPhaseAction('session-1', 'COMPLETED', 'updated-at'),
      ).resolves.toEqual({
        success: false,
        error: { message: '今の状態ではこの操作はできません' },
      });
    },
  );
});

describe('基本情報の保存・フェーズの変更・完了の競合', () => {
  it(
    'ほかの画面で先に更新されていたら、読み込み直しを促す',
    { meta: { criteria: ['sessions.detail.error.stale-message'] } },
    async () => {
      const saved = vi.fn();
      for (const { sessionPhase, run } of [
        {
          sessionPhase: 'RECRUITING',
          run: () =>
            updateBasicInfoAction('session-1', 'old-updated-at', {
              sessionName: 'テストセッション',
              sessionDescription: '参加者を募集します',
              maxParticipantCount: 4,
              isBeginnerFriendly: true,
              scenarioId: null,
              visibility: 'PUBLIC',
            }),
        },
        {
          sessionPhase: 'RECRUITING',
          run: () =>
            updateSessionPhaseAction(
              'session-1',
              'PREPARATION',
              'old-updated-at',
            ),
        },
        {
          sessionPhase: 'IN_PROGRESS',
          run: () => completeSessionAction('session-1', 'old-updated-at', {}),
        },
      ]) {
        vi.resetAllMocks();
        getCurrentUserId.mockResolvedValue(ok('host-1'));
        saved.mockResolvedValue({ data: [], error: null });
        const updateEq = vi.fn(() => ({ eq: updateEq, select: saved }));
        from.mockReturnValue({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  created_by_id: 'host-1',
                  session_phase: sessionPhase,
                  scenario_id: null,
                  max_participant_count: 4,
                  remaining_seat_count: 2,
                },
                error: null,
              }),
            }),
          }),
          update: () => ({ eq: updateEq }),
        });

        await expect(run()).resolves.toEqual({
          success: false,
          error: {
            message:
              'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください',
          },
        });
        expect(updateEq).toHaveBeenCalledWith('updated_at', 'old-updated-at');
        expect(revalidateSession).not.toHaveBeenCalled();
      }
    },
  );
});

describe('updateCharacterSheetAction', () => {
  it('申請中や辞退した利用者は、キャラシの URL を更新できない', async () => {
    for (const participantStatus of ['PENDING', 'WITHDRAWN']) {
      vi.resetAllMocks();
      getCurrentUserId.mockResolvedValue(ok('player-1'));
      const filters: ((status: string) => boolean)[] = [];
      const read = {
        eq: (column: string, value: string) => {
          if (column === 'participant_status')
            filters.push((status) => status === value);
          return read;
        },
        neq: (column: string, value: string) => {
          if (column === 'participant_status')
            filters.push((status) => status !== value);
          return read;
        },
        maybeSingle: async () => ({
          data: filters.every((matches) => matches(participantStatus))
            ? { user_id: 'player-1' }
            : null,
          error: null,
        }),
      };
      const update = vi.fn();
      from.mockReturnValue({ select: () => read, update });

      await expect(
        updateCharacterSheetAction('session-1', 'https://example.com/sheet'),
      ).resolves.toEqual({
        success: false,
        error: { message: 'このセッションに参加していません' },
      });
      expect(update).not.toHaveBeenCalled();
    }
  });

  it(
    '空の URL の保存で、自分のキャラシを未登録に戻す',
    { meta: { criteria: ['sessions.detail.sheet.clear'] } },
    async () => {
      vi.resetAllMocks();
      getCurrentUserId.mockResolvedValue(ok('player-1'));
      const read = {
        eq: () => read,
        neq: () => read,
        maybeSingle: async () => ({
          data: { user_id: 'player-1' },
          error: null,
        }),
      };
      const updateEq = vi.fn();
      updateEq
        .mockReturnValueOnce({ eq: updateEq })
        .mockResolvedValueOnce({ error: null });
      const update = vi.fn(() => ({ eq: updateEq }));
      from.mockReturnValue({ select: () => read, update });

      await expect(
        updateCharacterSheetAction('session-1', ''),
      ).resolves.toMatchObject({ success: true });
      expect(update).toHaveBeenCalledExactlyOnceWith({
        character_sheet_url: null,
      });
      expect(updateEq.mock.calls).toEqual([
        ['session_id', 'session-1'],
        ['user_id', 'player-1'],
      ]);
    },
  );
});
