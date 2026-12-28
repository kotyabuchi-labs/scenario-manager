import { describe, expect, it } from 'vitest';

import { formatScheduleSubmissionSummary } from '../formatScheduleSubmissionSummary';

import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';

const makeMembers = (submittedUserIds: readonly string[]) =>
  buildScheduleMembers({
    participants: [
      { user_id: 'player-a', participant_type: 'PLAYER' },
      { user_id: 'player-b', participant_type: 'PLAYER' },
      { user_id: 'spectator', participant_type: 'SPECTATOR' },
    ],
    session: { created_by_id: 'host', manager_ids: ['host'] },
    currentUserId: 'host',
    userNames: new Map([
      ['host', 'あき'],
      ['player-a', 'かい'],
      ['player-b', 'さき'],
      ['spectator', 'たく'],
    ]),
    submittedUserIds: new Set(submittedUserIds),
  });

describe('スケジュールの提出状況の整形', () => {
  it('全員が提出済みなら提出人数だけを表示する', () => {
    const members = makeMembers(['host', 'player-a', 'player-b', 'spectator']);

    expect(formatScheduleSubmissionSummary(members)).toBe(
      'スケジュールの提出 4 / 4人',
    );
  });

  it('観戦者1人が未提出なら名前を表示する', () => {
    const members = makeMembers(['host', 'player-a', 'player-b']);

    expect(formatScheduleSubmissionSummary(members)).toBe(
      'スケジュールの提出 3 / 4人（たくさんが未提出）',
    );
  });

  it('未提出が2人なら2人の名前を表示する', () => {
    const members = makeMembers(['player-a', 'spectator']);

    expect(formatScheduleSubmissionSummary(members)).toBe(
      'スケジュールの提出 2 / 4人（あきさん、さきさんが未提出）',
    );
  });

  it('未提出が3人以上なら先頭の名前と残りの人数を表示する', () => {
    const members = makeMembers(['host']);

    expect(formatScheduleSubmissionSummary(members)).toBe(
      'スケジュールの提出 1 / 4人（かいさんほか2人が未提出）',
    );
  });

  it('対象者がいない場合は0人と表示する', () => {
    expect(formatScheduleSubmissionSummary([])).toBe(
      'スケジュールの提出 0 / 0人',
    );
  });
});
