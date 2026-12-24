import { afterEach, describe, expect, it, vi } from 'vitest';

import { encodeWithin, fitWithin } from '../image';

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

describe('encodeWithin', () => {
  /** 1画素を1バイトとして書き出す、偽の canvas */
  const makeCanvas = (width: number, height: number) => {
    const canvas = {
      width,
      height,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback: BlobCallback, type: string) =>
        callback(
          new Blob([new Uint8Array(canvas.width * canvas.height)], { type }),
        ),
    };
    return canvas as unknown as HTMLCanvasElement;
  };

  const stubDocument = () =>
    vi.stubGlobal('document', { createElement: () => makeCanvas(0, 0) });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('上限に収まるなら、縮めずに書き出す', async () => {
    stubDocument();
    const file = await encodeWithin(makeCanvas(100, 100), 'element', 10_000);
    expect(file.size).toBe(10_000);
    expect(file.name).toBe('element');
    expect(file.type).toBe('image/webp');
  });

  it('上限を超えるなら、収まるまで縮める', async () => {
    stubDocument();
    const file = await encodeWithin(makeCanvas(100, 100), 'element', 3000);
    expect(file.size).toBe(50 * 50);
  });

  it('いちばん小さくしても収まらなければ失敗にする', async () => {
    stubDocument();
    await expect(
      encodeWithin(makeCanvas(100, 100), 'element', 100),
    ).rejects.toThrow('画像を上限の大きさに収められませんでした');
  });
});
