import { describe, expect, it } from 'vitest';

import { fitWithin } from '../image';

describe('fitWithin', () => {
  it('横長の画像は横幅を上限に合わせて縮小する', () => {
    expect(fitWithin(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
  });

  it('縦長の画像は高さを上限に合わせて縮小する', () => {
    expect(fitWithin(1440, 2560, 1920)).toEqual({ width: 1080, height: 1920 });
  });

  it('上限より小さな画像は拡大しない', () => {
    expect(fitWithin(1280, 720, 1920)).toEqual({ width: 1280, height: 720 });
  });

  it('長辺が上限と同じ画像は寸法を保つ', () => {
    expect(fitWithin(1920, 1080, 1920)).toEqual({ width: 1920, height: 1080 });
  });
});
