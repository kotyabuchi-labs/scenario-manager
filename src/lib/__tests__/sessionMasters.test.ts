import { describe, expect, it } from 'vitest';

import { resolveSessionMasterIds } from '../sessionMasters';

describe('resolveSessionMasterIds', () => {
  it.each([
    { type: 'PLAYER', masters: ['gm'] },
    { type: 'SPECTATOR', masters: ['gm'] },
    { type: 'KEEPER', masters: ['gm', 'creator'] },
  ] as const)('GM がいる卓に $type で参加している作成者の扱い', ({
    type,
    masters,
  }) => {
    expect(
      resolveSessionMasterIds(['gm', 'creator'], 'creator', [
        { userId: 'creator', participantType: type },
        { userId: 'gm', participantType: 'KEEPER' },
      ]),
    ).toEqual(masters);
  });

  it('参加していない作成者は進行役に含める', () => {
    expect(
      resolveSessionMasterIds(['gm', 'creator'], 'creator', [
        { userId: 'gm', participantType: 'KEEPER' },
      ]),
    ).toEqual(['gm', 'creator']);
  });

  it('GM がいなければ、プレイヤーとして参加している作成者が進行役になる', () => {
    expect(
      resolveSessionMasterIds(['creator'], 'creator', [
        { userId: 'creator', participantType: 'PLAYER' },
      ]),
    ).toEqual(['creator']);
  });
});
