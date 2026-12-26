import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAvailabilityWorkspaceData } from '../availability/adapter';
import { getScheduleRecommendations } from '../confirm/adapter';

import { createScheduleDb } from '@/__tests__/helpers/scheduleDb';
import { buildScheduleRecommendations } from '@/lib/availability/recommendation';

import type { ScheduleRows } from '@/__tests__/helpers/scheduleDb';
import type { Tables } from '@/db/types';

const { createDbClient } = vi.hoisted(() => ({ createDbClient: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({ createDbClient }));

const SESSION_ID = 'session';
const FIRST_START = '2026-12-06T10:00:00.000Z';
const FIRST_END = '2026-12-06T14:00:00.000Z';
const SPECTATOR_END = '2026-12-06T12:00:00.000Z';
const HOST_LAST_SUBMITTED_AT = '2026-11-27T23:30:00-05:00';

const timeBlock = (
  userId: Tables<'session_availability_time_blocks'>['user_id'],
  endAt: Tables<'session_availability_time_blocks'>['end_at'],
  overrides: Partial<Tables<'session_availability_time_blocks'>> = {},
): Tables<'session_availability_time_blocks'> => ({
  availability_time_block_id: `block-${userId}`,
  session_id: SESSION_ID,
  user_id: userId,
  start_at: FIRST_START,
  end_at: endAt,
  created_at: '2026-11-27T00:00:00.000Z',
  updated_at: '2026-11-28T03:30:00.000Z',
  ...overrides,
});

const hostFirstBlock = timeBlock('host', FIRST_END, {
  updated_at: HOST_LAST_SUBMITTED_AT,
});
const hostSecondBlock = timeBlock('host', '2026-12-13T14:00:00.000Z', {
  availability_time_block_id: 'block-host-2',
  start_at: '2026-12-13T10:00:00.000Z',
});
const playerBlock = timeBlock('player', FIRST_END);
const spectatorBlock = timeBlock('spectator', SPECTATOR_END);
const pendingBlock = timeBlock('pending', FIRST_END);

const participant = (
  userId: Tables<'session_participants'>['user_id'],
  type: Tables<'session_participants'>['participant_type'],
  status: Tables<'session_participants'>['participant_status'] = 'CONFIRMED',
) => ({
  session_id: SESSION_ID,
  user_id: userId,
  participant_type: type,
  participant_status: status,
});

const mockScheduleQueries = (includeUnsubmitted = true) => {
  const rowsByTable: ScheduleRows = {
    game_sessions: [
      {
        game_session_id: SESSION_ID,
        session_name: 'テストセッション',
        created_by_id: 'host',
        manager_ids: ['host'],
        scenario: { min_playtime: 180 },
      },
    ],
    session_participants: [
      participant('player', 'PLAYER'),
      participant('spectator', 'SPECTATOR'),
      participant('pending', 'PLAYER', 'PENDING'),
      ...(includeUnsubmitted ? [participant('unsubmitted', 'SPECTATOR')] : []),
    ],
    session_availability_time_blocks: [
      hostFirstBlock,
      playerBlock,
      spectatorBlock,
      pendingBlock,
      hostSecondBlock,
    ],
    game_schedule_time_blocks: [],
    users: [
      { user_id: 'host', user_name: '主催者' },
      {
        user_id: 'player',
        user_name: 'プレイヤー',
        image: '/storybook/avatar-haruka.jpg',
      },
      { user_id: 'spectator', user_name: '観戦者' },
      { user_id: 'unsubmitted', user_name: '未提出者' },
      { user_id: 'pending', user_name: '申請中' },
    ],
  };
  createDbClient.mockResolvedValue(createScheduleDb(rowsByTable));
};

beforeEach(() => {
  createDbClient.mockReset();
  // どの時間帯もこれからになる日
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00Z') });
  return () => vi.useRealTimers();
});

describe('スケジュールの提出画面のデータ取得', () => {
  it('主催者に参加者の行がなくてもスケジュールと最新の提出時刻を返す', async () => {
    mockScheduleQueries();

    const result = await getAvailabilityWorkspaceData(SESSION_ID, 'host');

    expect(result).toMatchObject({
      success: true,
      data: {
        myLastSubmittedAt: HOST_LAST_SUBMITTED_AT,
        myAvailabilityTimeBlocks: [
          { availabilityTimeBlockId: 'block-host', userId: 'host' },
          { availabilityTimeBlockId: 'block-host-2', userId: 'host' },
        ],
        otherUserAvailabilityTimeBlocks: [
          { userId: 'player', userName: 'プレイヤー' },
          { userId: 'spectator', userName: '観戦者' },
        ],
        members: [
          {
            userId: 'host',
            participantType: 'KEEPER',
            isHost: true,
            isCurrentUser: true,
            hasSubmitted: true,
          },
          {
            userId: 'player',
            hasSubmitted: true,
            image: '/storybook/avatar-haruka.jpg',
          },
          {
            userId: 'spectator',
            hasSubmitted: true,
            isRequired: false,
            image: null,
          },
          {
            userId: 'unsubmitted',
            userName: '未提出者',
            hasSubmitted: false,
            isRequired: false,
          },
        ],
      },
    });
  });

  it('他の人が閲覧しても主催者のスケジュールを含め、本人が未提出なら最終提出時刻を返さない', async () => {
    mockScheduleQueries();

    const result = await getAvailabilityWorkspaceData(
      SESSION_ID,
      'unsubmitted',
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        myLastSubmittedAt: null,
        myAvailabilityTimeBlocks: [],
        otherUserAvailabilityTimeBlocks: [
          {
            userId: 'host',
            userName: '主催者',
            participantType: 'KEEPER',
            isHost: true,
          },
          { userId: 'player' },
          { userId: 'spectator' },
          { userId: 'host', isHost: true },
        ],
      },
    });
  });
});

describe('日程の確定画面のおすすめ候補の取得', () => {
  it('主催者を補い、確定済み参加者のスケジュールで従来と同じ候補を出す', async () => {
    mockScheduleQueries(false);
    const expected = buildScheduleRecommendations({
      participants: [
        { userId: 'player', participantType: 'PLAYER', isHost: false },
        { userId: 'spectator', participantType: 'SPECTATOR', isHost: false },
        { userId: 'host', participantType: 'KEEPER', isHost: true },
      ],
      timeBlocks: [
        hostFirstBlock,
        playerBlock,
        spectatorBlock,
        hostSecondBlock,
      ].map(({ user_id, start_at, end_at }) => ({
        userId: user_id,
        startAt: start_at,
        endAt: end_at,
      })),
      minPlaytimeMinutes: 180,
    });

    expect(expected.map(({ group }) => group)).toEqual([
      'all_users',
      'required_users_only',
    ]);
    await expect(getScheduleRecommendations(SESSION_ID)).resolves.toEqual({
      success: true,
      data: expected,
    });
  });
});
