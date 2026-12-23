import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useImageUpload } from './useImageUpload';

const CONVERTED = '変換後の画像';

/** jsdom は画像の読み込みと canvas の描画をしないので、寸法と描画の指示だけを再現する。 */
const stubBrowserImage = (width: number, height: number) => {
  vi.stubGlobal(
    'Image',
    class {
      width = width;
      height = height;
      onload: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  URL.createObjectURL = vi.fn(() => 'blob:cover');
  URL.revokeObjectURL = vi.fn();
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D & GPUCanvasContext);
  const toBlob = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((callback, type = '') =>
      callback(new Blob([CONVERTED], { type })),
    );
  return { drawImage, toBlob };
};

const select = async (width: number, height: number) => {
  const browser = stubBrowserImage(width, height);
  const setImageValue = vi.fn<(file: File | null) => void>();
  const { result } = renderHook(() => useImageUpload({ setImageValue }));
  await act(() =>
    result.current.handleImageSelect({
      files: [new File(['original'], 'cover.png', { type: 'image/png' })],
    }),
  );
  const canvas = browser.toBlob.mock.contexts[0] as HTMLCanvasElement;
  return {
    saved: setImageValue.mock.lastCall?.[0],
    size: [canvas.width, canvas.height],
    // 元の画像から切り出す範囲（左・上・幅・高さ）と、描く範囲
    drawn: browser.drawImage.mock.lastCall?.slice(1),
  };
};

describe('useImageUpload', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it(
    '中央を正方形に切り抜き、600px を超えるときだけ縮めた JPEG を渡す',
    { meta: { criteria: ['scenarios.new.submit.thumbnail-square'] } },
    async () => {
      const wide = await select(1600, 900);
      expect(wide.drawn).toEqual([350, 0, 900, 900, 0, 0, 600, 600]);
      expect(wide.size).toEqual([600, 600]);
      expect(wide.saved?.type).toBe('image/jpeg');
      expect(wide.saved?.name).toBe('cover.jpg');
      expect(wide.saved?.size).toBe(new Blob([CONVERTED]).size);

      const tall = await select(800, 1200);
      expect(tall.drawn).toEqual([0, 200, 800, 800, 0, 0, 600, 600]);

      const small = await select(400, 300);
      expect(small.drawn).toEqual([50, 0, 300, 300, 0, 0, 300, 300]);
      expect(small.size).toEqual([300, 300]);
      expect(small.saved?.type).toBe('image/jpeg');
    },
  );
});
