import { describe, expect, it } from 'vitest';

import { buildScheduleMembers } from '../scheduleMembers';

describe('スケジュールの対象者', () => {
  it('確定済み参加者にいない主催者を必須のGMとして補う', () => {
    expect(
      buildScheduleMembers({
        participants: [],
        session: { created_by_id: 'host', manager_ids: ['host'] },
        userNames: new Map([['host', '主催者']]),
        submittedUserIds: new Set(['host']),
        currentUserId: 'host',
      }),
    ).toEqual([
      {
        userId: 'host',
        userName: '主催者',
        participantType: 'KEEPER',
        isHost: true,
        isCurrentUser: true,
        hasSubmitted: true,
        isRequired: true,
      },
    ]);
  });

  it('GM に外された作成者は、対象に入れない', () => {
    const members = buildScheduleMembers({
      participants: [{ user_id: 'gm', participant_type: 'KEEPER' }],
      session: { created_by_id: 'removed-creator', manager_ids: ['gm'] },
      userNames: new Map([['gm', 'ゲームマスター']]),
      submittedUserIds: new Set(),
      currentUserId: 'gm',
    });

    expect(members.map(({ userId }) => userId)).toEqual(['gm']);
  });

  it('参加済みの主催者の役割を保ち、主催者、GM、PL、観戦の順に名前で並べる', () => {
    const members = buildScheduleMembers({
      participants: [
        { user_id: 'player-b', participant_type: 'PLAYER' },
        { user_id: 'spectator', participant_type: 'SPECTATOR' },
        { user_id: 'player-a', participant_type: 'PLAYER' },
        { user_id: 'host', participant_type: 'PLAYER' },
        { user_id: 'gm', participant_type: 'KEEPER' },
      ],
      session: { created_by_id: 'host', manager_ids: ['host'] },
      userNames: new Map([
        ['host', '主催者'],
        ['gm', 'ゲームマスター'],
        ['player-a', 'あおい'],
        ['player-b', 'かえで'],
      ]),
      submittedUserIds: new Set(['gm', 'spectator']),
      currentUserId: 'player-b',
    });

    expect(members.map(({ userId }) => userId)).toEqual([
      'host',
      'gm',
      'player-a',
      'player-b',
      'spectator',
    ]);
    expect(members[0]).toMatchObject({
      participantType: 'PLAYER',
      isHost: true,
      isRequired: true,
    });
    expect(members[3]).toMatchObject({
      isCurrentUser: true,
      hasSubmitted: false,
      isRequired: true,
    });
    expect(members[4]).toMatchObject({
      userName: '退会済みユーザー',
      hasSubmitted: true,
      isRequired: false,
    });
  });
});
