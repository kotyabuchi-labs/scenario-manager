import { describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { buildSessionTimeline, getSessionDetail } from '../adapter';

const { createDbClient } = vi.hoisted(() => ({ createDbClient: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({ createDbClient }));

const confirmedAt = '2026-11-20T10:00:00Z';
const startAt = '2026-12-05T23:00:00Z';
const session = {
  ...mockSession,
  sessionPhase: 'COMPLETED' as const,
  schedulePhase: 'CONFIRMED' as const,
  scheduleDate: '2026-12-05T23:00:00+00:00',
  scheduleConfirmedAt: confirmedAt,
  completedAt: '2026-12-06T03:00:00Z',
};

describe('セッションのタイムライン', () => {
  it('開催日と確定日時を区別し、発生日時の新しい順に並べる', () => {
    const events = buildSessionTimeline(session);
    expect(events.slice(0, 2)).toMatchObject([
      { type: 'completed', description: 'セッションを完了' },
      {
        type: 'date_confirmed',
        date: confirmedAt,
        description: '日程を12月6日（日）8:00に確定',
      },
    ]);
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'approved',
          description: 'プレイヤーAさんの参加を承認',
        }),
        expect.objectContaining({
          type: 'applied',
          description: 'プレイヤーBさんが参加を申請',
        }),
      ]),
    );
    expect(events.at(-1)).toMatchObject({
      type: 'created',
      description: 'セッションを作成',
    });
  });

  it('確定枠からも開催日時を取得できる', () => {
    const events = buildSessionTimeline({
      ...session,
      scheduleDate: null,
      scheduleTimeBlocks: [
        {
          gameScheduleTimeBlockId: 'block',
          sessionId: session.gameSessionId,
          startAt,
          endAt: '2026-12-06T03:00:00Z',
          blockOrder: 1,
          createdAt: confirmedAt,
          updatedAt: confirmedAt,
          createdBy: session.createdById,
        },
      ],
    });
    expect(
      events.find(({ type }) => type === 'date_confirmed')?.description,
    ).toBe('日程を12月6日（日）8:00に確定');
  });

  it('遊んだ日を残して決め直したときは、新しく決まった日程を出す', () => {
    const block = (id: string, start: string, end: string) => ({
      gameScheduleTimeBlockId: id,
      sessionId: session.gameSessionId,
      startAt: start,
      endAt: end,
      blockOrder: 1,
      createdAt: confirmedAt,
      updatedAt: confirmedAt,
      createdBy: session.createdById,
    });
    const events = buildSessionTimeline({
      ...session,
      scheduleConfirmedAt: '2026-12-07T01:00:00Z',
      scheduleTimeBlocks: [
        block('played', startAt, '2026-12-06T03:00:00Z'),
        block('next', '2026-12-19T10:00:00Z', '2026-12-19T13:00:00Z'),
      ],
    });
    expect(
      events.find(({ type }) => type === 'date_confirmed')?.description,
    ).toBe('日程を12月19日（土）19:00に確定');
  });

  it('確定日時がNULLの既存セッションは確定イベントを出さない', () => {
    const events = buildSessionTimeline({
      ...session,
      scheduleConfirmedAt: null,
    });
    expect(events.some(({ type }) => type === 'date_confirmed')).toBe(false);
  });

  it('詳細取得時にDBの確定日時をcamelCaseへ変換する', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        game_session_id: session.gameSessionId,
        schedule_confirmed_at: confirmedAt,
        creator: { user_id: 'host', user_name: '主催' },
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    createDbClient.mockResolvedValue({
      from: vi.fn().mockReturnValue({ select }),
    });

    const result = await getSessionDetail(session.gameSessionId, false);
    expect(result).toMatchObject({
      success: true,
      data: { scheduleConfirmedAt: confirmedAt },
    });
  });
});
