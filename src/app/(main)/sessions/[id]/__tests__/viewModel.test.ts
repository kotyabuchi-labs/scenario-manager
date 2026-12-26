import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAllSystems } from '../../adapter';
import { mockSession } from '../__mocks__/detailMocks';
import { getSessionDetail, SessionNotFoundError } from '../adapter';
import { hasUserAvailabilitySubmission } from '../schedule/availability/adapter';
import { loadSessionDetailView, toSessionDetailView } from '../viewModel';

import { getPageViewerId } from '@/lib/pageViewerId';
import { ok } from '@/types/result';

import type { SessionDetail } from '../../interface';

vi.mock('../../adapter', () => ({
  getAllSystems: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));

const session = {
  gameSessionId: 'session',
  sessionName: '卓',
  sessionPhase: 'RECRUITING',
  schedulePhase: 'ADJUSTING',
  scheduleDate: null,
  scheduleConfirmedAt: null,
  rescheduledAt: null,
  sessionDescription: '',
  isBeginnerFriendly: false,
  visibility: 'FOLLOWERS_ONLY',
  maxParticipantCount: 4,
  remainingSeatCount: 3,
  tools: null,
  createdAt: mockSession.createdAt,
  updatedAt: '2026-01-01',
  sessionMemo: '秘密',
  scenario: null,
  scheduleTimeBlocks: [],
  links: [],
  keeper: null,
  creator: { userId: 'owner', userName: 'owner' },
  participants: [
    {
      userId: 'player',
      participantType: 'PLAYER',
      participantStatus: 'CONFIRMED',
      characterSheetUrl: 'https://private.test/sheet',
      hasCharacterSheet: true,
      applicationMessage: '非公開',
      user: {
        userId: 'player',
        userName: 'player',
        nickname: null,
        image: null,
        email: 'private@example.test',
      },
    },
  ],
} as unknown as SessionDetail;

describe('詳細の公開範囲', () => {
  it('ゲスト向け詳細に募集開始日時を保持する', () => {
    const view = toSessionDetailView(mockSession, 'guest', null);
    expect(view.createdAt).toBe(mockSession.createdAt);
  });

  it(
    'リンクは主催者と参加が確定した人にだけ渡す',
    { meta: { criteria: ['sessions.detail.links.non-member-hidden'] } },
    () => {
      const withLink = {
        ...session,
        links: [{ linkId: 'link', url: 'https://discord.gg/private' }],
        participants: [
          ...session.participants,
          {
            ...session.participants[0],
            userId: 'applicant',
            participantStatus: 'PENDING',
          },
        ],
      } as unknown as SessionDetail;
      const count = (
        role: Parameters<typeof toSessionDetailView>[1],
        userId: string | null,
      ) => toSessionDetailView(withLink, role, userId).links.length;

      expect(count('manager', 'owner')).toBe(1);
      expect(count('participant', 'player')).toBe(1);
      expect(count('participant', 'applicant')).toBe(0);
      expect(count('guest', null)).toBe(0);
    },
  );

  it('ゲスト向け詳細に残り席数とツール名を保持する', () => {
    const view = toSessionDetailView(
      { ...mockSession, remainingSeatCount: 0, tools: 'ココフォリア' },
      'guest',
      null,
    );
    expect(view.remainingSeatCount).toBe(0);
    expect(view.tools).toBe('ココフォリア');
  });

  it('再調整中は、残した遊んだ日を確定した日程として渡さない', () => {
    const played = {
      gameScheduleTimeBlockId: 'played',
      startAt: '2026-01-01T01:00:00Z',
      endAt: '2026-01-01T03:00:00Z',
    };
    const viewOf = (schedulePhase: SessionDetail['schedulePhase']) =>
      toSessionDetailView(
        {
          ...session,
          schedulePhase,
          scheduleTimeBlocks: [played],
        } as SessionDetail,
        'manager',
        'owner',
      ).scheduleTimeBlocks;
    expect(viewOf('ADJUSTING')).toEqual([]);
    expect(viewOf('CONFIRMED')).toEqual([played]);
  });

  it('ゲストに私有列を渡さず提出済みだけ表示できる', () => {
    const view = toSessionDetailView(session, 'guest', null);
    expect(view.visibility).toBe('FOLLOWERS_ONLY');
    expect(view).not.toHaveProperty('sessionMemo');
    expect(view.participants[0]).toMatchObject({
      characterSheetUrl: null,
      hasCharacterSheet: true,
    });
    expect(JSON.stringify(view)).not.toContain('private.test');
    expect(JSON.stringify(view)).not.toContain('private@example.test');
    expect(JSON.stringify(view)).not.toContain('非公開');
  });
  it('未確定の参加者は主催者と本人にだけ渡す', () => {
    const pending = {
      ...session.participants[0],
      userId: 'applicant',
      participantStatus: 'PENDING',
      user: {
        ...session.participants[0]?.user,
        userId: 'applicant',
        userName: '申請者',
      },
    } as SessionDetail['participants'][number];
    const withPending = {
      ...session,
      participants: [...session.participants, pending],
    } as SessionDetail;
    const ids = (
      role: Parameters<typeof toSessionDetailView>[1],
      userId: string | null,
    ) =>
      toSessionDetailView(withPending, role, userId).participants.map(
        (p) => p.userId,
      );

    expect(ids('guest', null)).toEqual(['player']);
    expect(
      JSON.stringify(toSessionDetailView(withPending, 'guest', null)),
    ).not.toContain('申請者');
    expect(ids('participant', 'player')).toEqual(['player']);
    expect(ids('participant', 'applicant')).toEqual(['player', 'applicant']);
    expect(ids('manager', 'owner')).toEqual(['player', 'applicant']);
  });
  it('本人と主催の操作に必要な値だけを保つ', () => {
    expect(
      toSessionDetailView(session, 'participant', 'player').participants[0]
        ?.characterSheetUrl,
    ).toBe('https://private.test/sheet');
    expect(toSessionDetailView(session, 'manager', 'owner').sessionMemo).toBe(
      '秘密',
    );
  });
});

describe('フォロワー限定セッションの詳細', () => {
  beforeEach(() => {
    vi.mocked(getSessionDetail).mockResolvedValue(ok(session));
    vi.mocked(getAllSystems).mockResolvedValue(ok([]));
    vi.mocked(hasUserAvailabilitySubmission).mockResolvedValue(ok(false));
  });

  it.each([
    ['未ログイン', null],
    ['GMでも参加者でもない人', 'stranger'],
  ])('%sには見つからないとして返す', async (_, viewerId) => {
    vi.mocked(getPageViewerId).mockResolvedValue(viewerId);

    const result = await loadSessionDetailView('session');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBeInstanceOf(SessionNotFoundError);
  });

  it.each([
    ['作成者', 'owner', 'manager'],
    ['参加者', 'player', 'participant'],
  ])('%sには詳細を返す', async (_, viewerId, userRole) => {
    vi.mocked(getPageViewerId).mockResolvedValue(viewerId);

    const result = await loadSessionDetailView('session');

    expect(result).toMatchObject({ success: true, data: { userRole } });
  });

  it('公開のセッションは誰にでも返す', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({ ...session, visibility: 'PUBLIC' } as SessionDetail),
    );
    vi.mocked(getPageViewerId).mockResolvedValue(null);

    const result = await loadSessionDetailView('session');

    expect(result).toMatchObject({
      success: true,
      data: { userRole: 'guest' },
    });
  });
});
