import { describe, expect, it } from 'vitest';

import { getApplicationOverview } from '../applicationOverview';

import type { ApplicationWithUser } from '../interface';
import type { ApplicationSearchParams } from '../searchParams';

const createApplication = (
  userId: string,
  participantStatus: ApplicationWithUser['participantStatus'],
  participantType: ApplicationWithUser['participantType'] = 'PLAYER',
): ApplicationWithUser => ({
  sessionId: 'session',
  userId,
  participantType,
  participantStatus,
  appliedAt: '2026-11-25T10:00:00Z',
  applicationMessage: null,
  approvedAt: null,
  user: { userId, userName: userId, nickname: '', image: null, bio: null },
});

const params: ApplicationSearchParams = {
  status: 'all',
  sort: 'newest',
  q: '',
};
const NO_OPTIMISTIC = new Map();

describe('getApplicationOverview の席の計算', () => {
  it('上限と残席の差に、楽観的に承認したプレイヤーを足す', () => {
    const overview = getApplicationOverview(
      [createApplication('a', 'PENDING'), createApplication('b', 'PENDING')],
      new Map([['a', 'CONFIRMED' as const]]),
      params,
      { maxParticipantCount: 3, remainingSeatCount: 2 },
    );

    expect(overview.occupied).toBe(2);
    expect(overview.isPlayerSeatFull).toBe(false);
  });

  it('使用席数が上限に達すると席が埋まったと判定する', () => {
    const overview = getApplicationOverview(
      [createApplication('a', 'PENDING')],
      new Map([['a', 'CONFIRMED' as const]]),
      params,
      { maxParticipantCount: 3, remainingSeatCount: 1 },
    );

    expect(overview.occupied).toBe(3);
    expect(overview.isPlayerSeatFull).toBe(true);
  });

  it('上限なしでは承認済みのプレイヤーを数え、席は埋まらない', () => {
    const overview = getApplicationOverview(
      [
        createApplication('a', 'CONFIRMED'),
        createApplication('b', 'CONFIRMED', 'SPECTATOR'),
      ],
      NO_OPTIMISTIC,
      params,
      { maxParticipantCount: 0, remainingSeatCount: 0 },
    );

    expect(overview.occupied).toBe(1);
    expect(overview.spectatorCount).toBe(1);
    expect(overview.isPlayerSeatFull).toBe(false);
  });

  it('残席が上限を超えていても使用席数は負にならない', () => {
    const overview = getApplicationOverview([], NO_OPTIMISTIC, params, {
      maxParticipantCount: 3,
      remainingSeatCount: 5,
    });

    expect(overview.occupied).toBe(0);
  });

  it('空白だけの検索語は絞り込みに使わない', () => {
    const overview = getApplicationOverview(
      [createApplication('a', 'PENDING')],
      NO_OPTIMISTIC,
      { ...params, q: '　 ' },
      { maxParticipantCount: 3, remainingSeatCount: 3 },
    );

    expect(overview.visibleCount).toBe(1);
  });
});
