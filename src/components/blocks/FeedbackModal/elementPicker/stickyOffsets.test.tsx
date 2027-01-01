import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { readStickyOffsets } from './stickyOffsets';

/** 張り付いている間だけ、本来の位置（natural）からずれて見える要素にする */
const setSticky = (id: string, natural: number, stuck: () => number) => {
  const element = document.getElementById(id);
  if (isNil(element)) throw new Error('要素がありません');
  vi.spyOn(element, 'getBoundingClientRect').mockImplementation(
    () =>
      new DOMRect(
        0,
        element.style.position === 'sticky' ? stuck() : natural,
        100,
        20,
      ),
  );
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('readStickyOffsets', () => {
  it('張り付いてずれた分を返し、画面の要素の指定は元に戻す', () => {
    document.body.innerHTML =
      '<p>本文</p><nav id="nav" style="position: sticky; top: 0px;"></nav>';
    const before = document.body.innerHTML;
    const nav = setSticky('nav', -300, () => 12);
    expect([...readStickyOffsets(document.body.querySelectorAll('*'))]).toEqual(
      [[nav, { x: 0, y: 312 }]],
    );
    expect(document.body.innerHTML).toBe(before);
  });

  it('張り付く部品の中の張り付く部品は、外側と一緒に動く分を除く', () => {
    document.body.innerHTML =
      '<div id="outer" style="position: sticky"><div id="inner" style="position: sticky"></div></div>';
    const outer = setSticky('outer', -300, () => 0);
    const inner = setSticky('inner', -280, () => 50);
    // 写す範囲の要素は、内側から順に渡されることがある
    const offsets = readStickyOffsets([inner, outer]);
    expect(offsets.get(outer)).toEqual({ x: 0, y: 300 });
    expect(offsets.get(inner)).toEqual({ x: 0, y: 30 });
  });
});
