import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { captureElementImage } from './captureElementImage';
import { drawElement } from './drawElement';

import { encodeWithin } from '@/lib/image';

vi.mock('./drawElement', () => ({ drawElement: vi.fn() }));
vi.mock('@/lib/image', () => ({ encodeWithin: vi.fn() }));

const image = new File(['見た目'], 'element', { type: 'image/webp' });

const setElement = (html: string, width: number, height: number) => {
  document.body.innerHTML = html;
  const element = document.querySelector<HTMLElement>('#t');
  if (element === null) throw new Error('要素がありません');
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, width, height),
  );
  return element;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(drawElement).mockResolvedValue(document.createElement('canvas'));
  vi.mocked(encodeWithin).mockResolvedValue(image);
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('captureElementImage', () => {
  it('描いた画像を、500KBに収めたファイルにして返す', async () => {
    const element = setElement('<p id="t">残り3席</p>', 200, 40);

    expect(await captureElementImage(element)).toBe(image);
    expect(encodeWithin).toHaveBeenCalledExactlyOnceWith(
      expect.any(HTMLCanvasElement),
      'element',
      500 * 1024,
    );
  });

  it('大きさの無い要素は、画像にしない', async () => {
    const element = setElement('<p id="t"></p>', 200, 0);

    expect(await captureElementImage(element)).toBeNull();
    expect(drawElement).not.toHaveBeenCalled();
  });

  it('利用者が書いた文章の中の要素は、画像にしない', async () => {
    const element = setElement(
      '<div contenteditable="true"><p id="t">秘密</p></div>',
      200,
      40,
    );

    expect(await captureElementImage(element)).toBeNull();
    expect(drawElement).not.toHaveBeenCalled();
  });

  it('描けなかったときは null を返す', async () => {
    vi.mocked(drawElement).mockRejectedValue(new Error('描けません'));
    const element = setElement('<p id="t">残り3席</p>', 200, 40);

    expect(await captureElementImage(element)).toBeNull();
  });
});
