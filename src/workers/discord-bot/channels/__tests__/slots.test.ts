import { describe, expect, it } from 'vitest';

import { assignSlots } from '../slots';
import { slotsOf } from './storedChannel';

const player = (userId: string, slot: number | null = null) => ({
  userId,
  slot,
});

describe('assignSlots', () => {
  it('割り当てた人はその番号、ほかの人は確定した順に空いている番号に入る', () => {
    expect(
      assignSlots([player('a'), player('b', 1), player('c')], [], 4),
    ).toEqual(slotsOf({ 1: 'b', 2: 'a', 3: 'c' }));
  });

  it('未割り当ての人は、確定の順が変わっても前の番号を使い続ける', () => {
    expect(
      assignSlots([player('a'), player('b')], slotsOf({ 1: 'b', 3: 'a' }), 4),
    ).toEqual(slotsOf({ 1: 'b', 3: 'a' }));
  });

  it('前の番号がほかの人に割り当てられたら、空いている番号へ移る', () => {
    expect(
      assignSlots(
        [player('a'), player('b', 1)],
        slotsOf({ 1: 'a', 2: 'b' }),
        4,
      ),
    ).toEqual(slotsOf({ 1: 'b', 2: 'a' }));
  });

  it('抜けた人の番号は、次に確定した人が使う', () => {
    expect(assignSlots([player('c')], slotsOf({ 1: 'a' }), 2)).toEqual(
      slotsOf({ 1: 'c' }),
    );
  });

  it('番号が足りなければ、入れない人は担当なしになる', () => {
    expect(assignSlots([player('a'), player('b')], [], 1)).toEqual(
      slotsOf({ 1: 'a' }),
    );
  });
});
