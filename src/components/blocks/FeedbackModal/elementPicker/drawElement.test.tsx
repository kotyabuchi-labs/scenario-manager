import { domToCanvas } from 'modern-screenshot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawElement } from './drawElement';
import { readUsedFontCss } from './readUsedFontCss';
import { waitForSettledStyle } from './waitForSettledStyle';

vi.mock('modern-screenshot', () => ({ domToCanvas: vi.fn() }));
vi.mock('./readUsedFontCss', () => ({ readUsedFontCss: vi.fn() }));
vi.mock('./waitForSettledStyle', () => ({ waitForSettledStyle: vi.fn() }));

const size = { width: 200, height: 40 };

/** 指定した不透明度の画素を1つ持つ、偽の canvas */
const makeCanvas = (alpha: number) => {
  const canvas = document.createElement('canvas');
  const context = {
    getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, alpha]) }),
  };
  vi.spyOn(canvas, 'getContext').mockReturnValue(
    context as unknown as ReturnType<typeof canvas.getContext>,
  );
  return canvas;
};

const setElement = (html: string) => {
  document.body.innerHTML = html;
  const element = document.body.firstElementChild;
  if (element === null) throw new Error('要素がありません');
  return element;
};

type DrawOptions = {
  scale: number;
  font: false | { cssText: string };
  filter: (node: Node) => boolean;
  onCloneEachNode: (cloned: Node) => void;
};

/** ライブラリに渡した設定（重ねた型の都合で、2つ目の引数を型から取れない） */
const getOptions = () => {
  const call: unknown[] = vi.mocked(domToCanvas).mock.lastCall ?? [];
  return call[1] as DrawOptions;
};

beforeEach(() => {
  vi.mocked(domToCanvas).mockResolvedValue(makeCanvas(255));
  vi.mocked(readUsedFontCss).mockResolvedValue('');
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.resetAllMocks();
});

describe('drawElement', () => {
  it.each([
    ['1行の入力欄', '<input value="秘密">'],
    ['複数行の入力欄', '<textarea>秘密</textarea>'],
    ['選択欄', '<select><option selected>秘密</option></select>'],
    ['編集できる領域', '<div contenteditable="true"><p>秘密</p></div>'],
    ['部品の選択欄の値', '<span data-part="value-text">秘密</span>'],
    ['書いた内容を映した場所', '<div data-user-value><b>秘密</b></div>'],
  ])('%sは、複製から中身を消し、画面の要素は変えない', async (_name, html) => {
    const element = setElement(html);
    const before = element.outerHTML;
    await drawElement(element, size);

    // 子を写し終えた複製が、要素ごとに渡される
    const cloned = document.importNode(element, true);
    getOptions().onCloneEachNode(cloned);
    expect(cloned.outerHTML).not.toContain('秘密');
    expect(element.outerHTML).toBe(before);
  });

  it('ほかの要素の中身は消さない', async () => {
    const element = setElement('<p>残り3席</p>');
    await drawElement(element, size);
    const cloned = document.importNode(element, true);
    getOptions().onCloneEachNode(cloned);
    expect(cloned.outerHTML).toBe('<p>残り3席</p>');
  });

  it('長辺が2000pxを超えないように描く', async () => {
    await drawElement(setElement('<main></main>'), {
      width: 1000,
      height: 8000,
    });
    expect(getOptions().scale).toBe(0.25);
  });

  it('開き直した送るダイアログと、その背景は描かない', async () => {
    await drawElement(setElement('<main></main>'), size);
    const { filter } = getOptions();
    expect(filter(setElement('<div data-part="positioner"></div>'))).toBe(
      false,
    );
    expect(filter(setElement('<div data-part="backdrop"></div>'))).toBe(false);
    expect(filter(setElement('<div>本文</div>'))).toBe(true);
  });

  it('単独のアイコンは、画面での色と大きさを写した複製を描く', async () => {
    const icon = setElement(
      '<svg width="1em" height="1em" fill="currentColor" style="color: rgb(10, 20, 30)"></svg>',
    );
    await drawElement(icon, { width: 32, height: 32 });
    const drawn = vi.mocked(domToCanvas).mock.lastCall?.[0];
    if (!(drawn instanceof SVGElement)) throw new Error('SVG ではありません');
    expect(drawn).not.toBe(icon);
    expect(drawn.getAttribute('width')).toBe('32');
    expect(drawn.getAttribute('height')).toBe('32');
    expect(drawn.style.color).toBe('rgb(10, 20, 30)');
    expect(icon.getAttribute('width')).toBe('1em');
  });

  it('要素の文字に使うフォントだけを埋め込む', async () => {
    vi.mocked(readUsedFontCss).mockResolvedValue('@font-face {}');
    await drawElement(setElement('<p>残り3席</p>'), size);
    expect(getOptions().font).toEqual({ cssText: '@font-face {}' });
  });

  it('埋め込むフォントが無いときは、フォントを取りに行かない', async () => {
    await drawElement(setElement('<p>残り3席</p>'), size);
    expect(getOptions().font).toBe(false);
  });

  it('選んだ要素の見た目が落ち着いてから描く', async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    vi.mocked(waitForSettledStyle).mockReturnValue(promise);
    const drawing = drawElement(setElement('<p>a</p>'), size);
    await vi.waitFor(() => expect(waitForSettledStyle).toHaveBeenCalled());
    expect(domToCanvas).not.toHaveBeenCalled();
    resolve();
    await drawing;
    expect(domToCanvas).toHaveBeenCalledOnce();
  });

  it('何も描けていない画像は、失敗にする', async () => {
    vi.mocked(domToCanvas).mockResolvedValue(makeCanvas(0));
    await expect(drawElement(setElement('<p>a</p>'), size)).rejects.toThrow(
      '何も描けませんでした',
    );
  });
});
