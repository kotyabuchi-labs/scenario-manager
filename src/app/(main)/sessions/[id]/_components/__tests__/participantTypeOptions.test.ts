import { describe, expect, it } from 'vitest';

import { getParticipantTypeOptions } from '../participantTypeOptions';

describe('参加申請の参加タイプ', () => {
  it('GM がいる募集では、プレイヤーと観戦者を選べる', () => {
    expect(getParticipantTypeOptions(true)).toEqual([
      {
        value: 'PLAYER',
        label: 'プレイヤー',
      },
      {
        value: 'SPECTATOR',
        label: '観戦者',
        description: '参加人数に含まれません',
      },
    ]);
  });

  it('GM がいない募集では、GM も選べる', () => {
    expect(getParticipantTypeOptions(false)).toEqual([
      {
        value: 'KEEPER',
        label: 'GM',
      },
      ...getParticipantTypeOptions(true),
    ]);
  });
});
