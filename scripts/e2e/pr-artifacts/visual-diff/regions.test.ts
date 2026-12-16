import { describe, expect, it } from 'vitest';

import { findRegions } from './regions';

/** 幅×高さの差のマスクを作り、`boxes` の範囲の画素を変わった画素にする。 */
const mask = (
  width: number,
  height: number,
  boxes: ReadonlyArray<[number, number, number, number]>,
) => {
  const data = new Uint8Array(width * height * 4);
  for (const [x, y, boxWidth, boxHeight] of boxes)
    for (let row = y; row < y + boxHeight; row++)
      for (let column = x; column < x + boxWidth; column++)
        data[(row * width + column) * 4 + 3] = 255;
  return data;
};

describe('findRegions', () => {
  it('差が無ければ箇所も無い', () => {
    expect(findRegions(mask(100, 100, []), 100, 100)).toEqual([]);
  });

  it('離れた差は別の箇所にし、上から順に並べる', () => {
    const regions = findRegions(
      mask(400, 400, [
        [300, 300, 20, 20],
        [10, 10, 20, 10],
      ]),
      400,
      400,
    );

    expect(regions).toEqual([
      { x: 0, y: 0, width: 32, height: 32 },
      { x: 288, y: 288, width: 32, height: 32 },
    ]);
  });

  it('近い差（升目2つ分までの隙間）は1つの箇所につなげる', () => {
    const regions = findRegions(
      mask(400, 100, [
        [0, 0, 10, 10],
        [40, 0, 10, 10],
      ]),
      400,
      100,
    );

    expect(regions).toEqual([{ x: 0, y: 0, width: 64, height: 16 }]);
  });

  it('画像の端で矩形を切り詰める', () => {
    expect(findRegions(mask(20, 20, [[10, 10, 10, 10]]), 20, 20)).toEqual([
      { x: 0, y: 0, width: 20, height: 20 },
    ]);
  });

  it('ごく小さな差（4画素未満）にはピンを打たない', () => {
    expect(findRegions(mask(100, 100, [[50, 50, 1, 3]]), 100, 100)).toEqual([]);
  });

  it('箇所が多すぎるときは、差の大きい9件だけを残す', () => {
    const boxes = Array.from(
      { length: 12 },
      (_, i): [number, number, number, number] => [i * 100, 0, 5 + i, 5 + i],
    );

    const regions = findRegions(mask(1200, 50, boxes), 1200, 50);

    expect(regions).toHaveLength(9);
    expect(regions[0]?.x).toBe(288);
  });
});
