import { describe, expect, it } from 'vitest';

import { countPlayerSlots } from '../playerSlots';

describe('countPlayerSlots', () => {
  it.each([
    ['確定した人と空席の合計', 4, 1, 3, 4],
    ['8を超える席は8まで', 12, 10, 2, 8],
    ['制限なしは8', 0, 0, 2, 8],
    ['上限を超えて参加しているときは参加している人の数', 3, -1, 4, 4],
  ])('%s', (_, maxParticipantCount, remainingSeatCount, confirmed, expected) => {
    expect(
      countPlayerSlots({
        maxParticipantCount,
        remainingSeatCount,
        confirmedPlayerCount: confirmed,
      }),
    ).toBe(expected);
  });
});
