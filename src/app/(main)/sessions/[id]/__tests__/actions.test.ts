import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateBasicInfoAction, updateSessionPhaseAction } from '../actions';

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

  it.each([
    {
      name: 'ほかの画面で先に更新されていたら、読み込み直しを促す',
      saved: { data: [], error: null },
      message:
        'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください',
    },
    {
      name: 'DB の文言は画面に渡さず、決まった文に替える',
      saved: { data: null, error: { message: 'secret detail' } },
      message: '基本情報の更新に失敗しました',
    },
  ])('$name', async ({ saved, message }) => {
    updateEq.mockReturnValue({
      eq: updateEq,
      select: vi.fn().mockResolvedValue(saved),
    });

    await expect(
      updateBasicInfoAction(sessionId, updatedAt, info),
    ).resolves.toEqual({ success: false, error: { message } });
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
  it('今のフェーズから移れないときは、フェーズの内部の名前を出さずに断る', async () => {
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
  });
});
