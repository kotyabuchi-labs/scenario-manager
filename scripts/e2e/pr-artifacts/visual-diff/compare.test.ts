import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';

import { compareScreenshots } from './compare';

/** 塗りつぶした PNG を作る。`marks` の座標だけ黒にする。 */
const png = (
  width: number,
  height: number,
  marks: ReadonlyArray<[number, number]> = [],
) => {
  const image = new PNG({ width, height });
  image.data.fill(255);
  for (const [x, y] of marks) {
    const offset = (y * width + x) * 4;
    image.data[offset] = 0;
    image.data[offset + 1] = 0;
    image.data[offset + 2] = 0;
  }
  return PNG.sync.write(image);
};

describe('compareScreenshots', () => {
  it('同じ画像は差なし', () => {
    expect(compareScreenshots(png(100, 100), png(100, 100))).toEqual({
      status: 'unchanged',
      diffRatio: 0,
      width: 100,
      height: 100,
      regions: [],
    });
  });

  it('変わった画素が 20 未満なら差なしとみなす', () => {
    const marks = Array.from({ length: 19 }, (_, i): [number, number] => [
      i * 10,
      50,
    ]);

    expect(compareScreenshots(png(100, 100), png(100, 100, marks)).status).toBe(
      'unchanged',
    );
  });

  it('縦に長い画像でも、20 画素以上の変化は変化ありにする', () => {
    const marks = Array.from({ length: 20 }, (_, i): [number, number] => [
      i * 5,
      50,
    ]);

    const result = compareScreenshots(png(100, 3000), png(100, 3000, marks));

    expect(result.status).toBe('changed');
    expect(result.diffRatio).toBeCloseTo(20 / 300_000);
  });

  it('大きさが 1px でも違えば、中身が同じでも変化ありにする', () => {
    expect(compareScreenshots(png(100, 100), png(100, 101)).status).toBe(
      'changed',
    );
  });

  it('大きさが違えば、はみ出た部分も差として数える', () => {
    const result = compareScreenshots(png(100, 100), png(100, 120));

    expect(result.status).toBe('changed');
    expect(result.diffRatio).toBeCloseTo(2000 / 12000);
    expect(result).toMatchObject({ width: 100, height: 120 });
  });

  it('変わった箇所を矩形で返す', () => {
    const marks = Array.from({ length: 20 }, (_, i): [number, number] => [
      40 + (i % 5),
      40 + Math.floor(i / 5),
    ]);

    expect(
      compareScreenshots(png(100, 100), png(100, 100, marks)).regions,
    ).toEqual([{ x: 32, y: 32, width: 16, height: 16 }]);
  });
});
