import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { createParticipant } from '../../../../__mocks__/sessionMocks';
import { countPendingCharacterSheets } from '../pendingCharacterSheets';

const GM = '01HKEEPER00000000000000001';

const player = (
  userId: string,
  overrides: Parameters<typeof createParticipant>[0] = {},
) => {
  const participant = createParticipant({
    userId,
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    characterSheetUrl: null,
    ...overrides,
  });
  return {
    ...participant,
    hasCharacterSheet: !isNil(participant.characterSheetUrl),
  };
};

describe('countPendingCharacterSheets', () => {
  it('確定したプレイヤーのうち、キャラシが未登録の人を数える', () => {
    const participants = [
      player('01HPLAYER000000000000000001'),
      player('01HPLAYER000000000000000002', {
        characterSheetUrl: 'https://example.com/sheet',
      }),
      player('01HPLAYER000000000000000003'),
    ];
    expect(countPendingCharacterSheets(participants, GM)).toBe(2);
  });

  it('申請中のプレイヤー・GM・見学者と、促す本人は数えない', () => {
    const participants = [
      player('01HPLAYER000000000000000001', { participantStatus: 'PENDING' }),
      player(GM, { participantType: 'KEEPER' }),
      player('01HSPECTATOR00000000000001', { participantType: 'SPECTATOR' }),
      player('01HCREATOR0000000000000001'),
    ];
    expect(
      countPendingCharacterSheets(participants, '01HCREATOR0000000000000001'),
    ).toBe(0);
  });
});
