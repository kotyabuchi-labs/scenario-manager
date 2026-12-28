import { describe, expect, it } from 'vitest';

import {
  buildConfirmCalendarDays,
  buildSubmitCalendarDays,
} from '../calendarDays';

import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';

import type { AvailabilityTimeBlockWithUser } from '../../interface';

const timeBlock = (
  day: number,
  startHour = 19,
  endHour = 22,
  endDay = day,
) => ({
  startAt: new Date(Date.UTC(2026, 11, day, startHour - 9)).toISOString(),
  endAt: new Date(Date.UTC(2026, 11, endDay, endHour - 9)).toISOString(),
});

const userTimeBlock = (
  userId: string,
  day: number,
  startHour = 19,
): AvailabilityTimeBlockWithUser => {
  const block = timeBlock(day, startHour);
  return {
    ...block,
    availabilityTimeBlockId: `${userId}-${day}-${startHour}`,
    sessionId: 'session',
    userId,
    userName: userId,
    participantType: userId === 'spectator' ? 'SPECTATOR' : 'PLAYER',
    isHost: false,
    createdAt: block.startAt,
    updatedAt: block.startAt,
  };
};

describe('buildSubmitCalendarDays', () => {
  it('自分の時間帯を開始時刻順に表示し、他の人がいても白い面を使う', () => {
    const days = buildSubmitCalendarDays(
      [timeBlock(9, 21, 1, 10), timeBlock(9, 12, 15)],
      [userTimeBlock('player', 9), userTimeBlock('spectator', 9)],
    );

    expect(days).toEqual({
      '2026-12-09': {
        level: 0,
        lines: ['12:00〜15:00', '21:00〜翌1:00'],
        caption: '他2人が参加可能',
        label:
          'あなたのスケジュール2件 12:00〜15:00、21:00〜翌1:00 他2人が参加可能',
      },
    });
  });

  it('他の人の複数の時間帯を1人と数え、日ごとの人数で濃さを変える', () => {
    const days = buildSubmitCalendarDays(
      [],
      [
        userTimeBlock('player', 8, 16),
        userTimeBlock('player', 8, 19),
        userTimeBlock('player', 9),
        userTimeBlock('spectator', 9),
      ],
    );

    expect(days).toEqual({
      '2026-12-08': {
        level: 1,
        caption: '他1人が参加可能',
        label: 'あなたのスケジュール0件 他1人が参加可能',
      },
      '2026-12-09': {
        level: 2,
        caption: '他2人が参加可能',
        label: 'あなたのスケジュール0件 他2人が参加可能',
      },
    });
  });

  it('自分の時間帯だけの日は他の人の人数を表示も読み上げもしない', () => {
    expect(buildSubmitCalendarDays([timeBlock(9)], [])['2026-12-09']).toEqual({
      level: 0,
      lines: ['19:00〜22:00'],
      label: 'あなたのスケジュール1件 19:00〜22:00',
    });
    expect(buildSubmitCalendarDays([], [])).toEqual({});
  });
});

describe('buildConfirmCalendarDays', () => {
  const members = buildScheduleMembers({
    participants: [
      { user_id: 'player-1', participant_type: 'PLAYER' },
      { user_id: 'player-2', participant_type: 'PLAYER' },
      { user_id: 'player-3', participant_type: 'PLAYER' },
      { user_id: 'spectator', participant_type: 'SPECTATOR' },
    ],
    session: { created_by_id: 'host', manager_ids: ['host'] },
    userNames: new Map(),
    submittedUserIds: new Set([
      'host',
      'player-1',
      'player-2',
      'player-3',
      'spectator',
    ]),
    currentUserId: 'host',
  });

  it(
    '必須参加者を日ごとに重複なく数え、全員・半数以上・1人以上の濃さを付ける',
    { meta: { criteria: ['sessions.schedule.confirm.calendar-count'] } },
    () => {
      const days = buildConfirmCalendarDays(
        {
          members,
          myAvailabilityTimeBlocks: [
            userTimeBlock('host', 8),
            userTimeBlock('host', 9),
            userTimeBlock('host', 10),
            userTimeBlock('host', 10, 17),
          ],
          otherUserAvailabilityTimeBlocks: [
            userTimeBlock('player-1', 8),
            userTimeBlock('player-2', 8),
            userTimeBlock('player-3', 8),
            userTimeBlock('player-1', 9),
            userTimeBlock('spectator', 10),
            userTimeBlock('spectator', 11),
            userTimeBlock('former-member', 11),
          ],
        },
        [timeBlock(8, 20), timeBlock(11, 20)],
      );

      expect(days['2026-12-08']).toEqual({
        level: 3,
        caption: '4/4',
        lines: ['20:00〜22:00'],
        label: '全員 必須参加者4/4人が参加可能 選択中の日程 20:00〜22:00',
      });
      expect(days['2026-12-09']).toMatchObject({
        level: 2,
        caption: '2/4',
        label: '半数以上 必須参加者2/4人が参加可能',
      });
      expect(days['2026-12-10']).toMatchObject({
        level: 1,
        caption: '1/4',
        label: '1人以上 必須参加者1/4人が参加可能',
      });
      expect(days['2026-12-11']).toMatchObject({
        level: 0,
        lines: ['20:00〜22:00'],
      });
    },
  );

  it('未提出の必須参加者も分母に含める', () => {
    const unsubmittedMembers = members.map((member) =>
      member.userId === 'host' ? member : { ...member, hasSubmitted: false },
    );
    const days = buildConfirmCalendarDays(
      {
        members: unsubmittedMembers,
        myAvailabilityTimeBlocks: [userTimeBlock('host', 9)],
        otherUserAvailabilityTimeBlocks: [],
      },
      [],
    );

    expect(days['2026-12-09']).toMatchObject({ level: 1, caption: '1/4' });
  });

  it('必須参加者が0人でも選択した日程が全員参加可能にはならない', () => {
    const days = buildConfirmCalendarDays(
      {
        members: members.filter(({ isRequired }) => !isRequired),
        myAvailabilityTimeBlocks: [],
        otherUserAvailabilityTimeBlocks: [userTimeBlock('spectator', 9)],
      },
      [timeBlock(9)],
    );

    expect(days['2026-12-09']).toEqual({
      level: 0,
      lines: ['19:00〜22:00'],
      label: '必須参加者0人中、参加可能な人は0人 選択中の日程 19:00〜22:00',
    });
  });
});
