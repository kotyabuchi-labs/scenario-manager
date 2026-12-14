import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateBasicInfoAction } from '../actions';

import type { SessionBasicInfoValues } from '../schema';

const { from, getCurrentUserId, revalidateSession } = vi.hoisted(() => ({
  from: vi.fn(),
  getCurrentUserId: vi.fn(),
  revalidateSession: vi.fn(),
}));

vi.mock('../../adapter', () => ({ getCurrentUserId }));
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
    getCurrentUserId.mockResolvedValue('host-1');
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
    getCurrentUserId.mockResolvedValue('participant-1');

    const result = await updateBasicInfoAction(sessionId, updatedAt, info);

    expect(result).toEqual({
      success: false,
      error: new Error('この操作を行う権限がありません'),
    });
    expect(update).not.toHaveBeenCalled();
    expect(revalidateSession).not.toHaveBeenCalled();
  });
});
