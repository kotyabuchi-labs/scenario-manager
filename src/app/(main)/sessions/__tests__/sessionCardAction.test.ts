import { describe, expect, it } from 'vitest';

import { getSessionCardActionLabel } from '../sessionCardAction';

type Card = Parameters<typeof getSessionCardActionLabel>[0];

const confirmedPlayer: Card = {
  isHost: false,
  sessionPhase: 'PREPARATION',
  schedulePhase: 'ADJUSTING',
  myParticipantStatus: 'CONFIRMED',
  pendingApplicationCount: 0,
  hasAvailabilitySubmission: false,
};

describe('getSessionCardActionLabel', () => {
  it.each<[Partial<Card>, string]>([
    [{}, 'スケジュールを提出'],
    [{ hasAvailabilitySubmission: true }, '詳細を見る'],
    [{ schedulePhase: 'CONFIRMED' }, '詳細を見る'],
    [{ sessionPhase: 'IN_PROGRESS' }, '詳細を見る'],
    [{ myParticipantStatus: 'WITHDRAWN' }, '詳細を見る'],
    [{ myParticipantStatus: 'PENDING' }, '承認待ち'],
    [{ isHost: true, myParticipantStatus: null }, 'スケジュールを提出'],
    [{ isHost: true, myParticipantStatus: 'PENDING' }, 'スケジュールを提出'],
    [
      {
        isHost: true,
        myParticipantStatus: 'PENDING',
        pendingApplicationCount: 2,
      },
      '申請を確認',
    ],
    [{ pendingApplicationCount: 2 }, 'スケジュールを提出'],
  ])('%j → %s', (overrides, label) => {
    expect(
      getSessionCardActionLabel({ ...confirmedPlayer, ...overrides }),
    ).toBe(label);
  });
});
