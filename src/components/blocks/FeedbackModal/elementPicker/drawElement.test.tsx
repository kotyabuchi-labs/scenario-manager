import { createContext, domToCanvas } from 'modern-screenshot';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawElement } from './drawElement';
import { drawOutline } from './drawOutline';
import { readUsedFontCss } from './readUsedFontCss';
import { waitForSettledStyle } from './waitForSettledStyle';

vi.mock('modern-screenshot', () => ({
  createContext: vi.fn(),
  domToCanvas: vi.fn(),
}));
vi.mock('./drawOutline', () => ({ drawOutline: vi.fn() }));
vi.mock('./readUsedFontCss', () => ({ readUsedFontCss: vi.fn() }));
vi.mock('./waitForSettledStyle', () => ({ waitForSettledStyle: vi.fn() }));

/** 指定した不透明度の画素を1つ持つ、偽の描画先 */
const mockCanvas = (alpha: number) => {
  const context = {
    getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, alpha]) }),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as ReturnType<HTMLCanvasElement['getContext']>,
  );
  return context;
};

const SCREEN = { width: 1000, height: 800 };

/** 要素の置き場所。data-box に「左 上 幅 高さ」を書く（無ければ画面全体） */
const readBox = (element: Element) => {
  const [x = 0, y = 0, width = SCREEN.width, height = SCREEN.height] = (
    element.getAttribute('data-box') ?? ''
  )
    .split(' ')
    .filter(Boolean)
    .map(Number);
  return new DOMRect(x, y, width, height);
};

const setPage = (html: string) => {
  document.body.innerHTML = html;
  const element = document.querySelector('#t');
  if (isNil(element)) throw new Error('要素がありません');
  return element;
};

const find = (selector: string) => {
  const element = document.querySelector(selector);
  if (isNil(element)) throw new Error(`${selector} がありません`);
  return element;
};

type DrawOptions = {
  scale: number;
  width: number;
  height: number;
  font: false | { cssText: string };
  style: Record<string, string>;
  filter: (node: Node) => boolean;
  onCloneEachNode: (cloned: Node) => void;
};

/** ライブラリに渡した設定（重ねた型の都合で、2つ目の引数を型から取れない） */
const getOptions = () => {
  const call: unknown[] = vi.mocked(createContext).mock.lastCall ?? [];
  return call[1] as DrawOptions;
};

/** ライブラリと同じ順で、写し始めるときに選び、子を写し終えてから複製を渡す */
const cloneAsLibrary = (node: Element): Element => {
  const { filter, onCloneEachNode } = getOptions();
  const cloned = document.importNode(node);
  for (const child of node.childNodes) {
    if (!filter(child)) continue;
    cloned.appendChild(
      child instanceof Element
        ? cloneAsLibrary(child)
        : document.importNode(child),
    );
  }
  onCloneEachNode(cloned);
  return cloned;
};

const TARGET = '<p id="t" data-box="400 300 200 40">残り3席</p>';

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      return readBox(this);
    },
  );
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
    SCREEN.width,
  );
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
    SCREEN.height,
  );
  mockCanvas(255);
  vi.mocked(createContext).mockResolvedValue({} as never);
  vi.mocked(domToCanvas).mockImplementation(async () =>
    document.createElement('canvas'),
  );
  vi.mocked(readUsedFontCss).mockResolvedValue('');
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('drawElement', () => {
  it('画面全体を描いてから、要素の周りの範囲を切り出し、要素を破線で囲む', async () => {
    const context = mockCanvas(255);
    const canvas = await drawElement(setPage(TARGET));

    expect(getOptions()).toMatchObject({ ...SCREEN, scale: 1 });
    // 横は 500 を、縦は 320 を真ん中にした 720×320
    expect([canvas.width, canvas.height]).toEqual([720, 320]);
    expect(context.drawImage).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      -140,
      -160,
    );
    expect(drawOutline).toHaveBeenCalledExactlyOnceWith(
      canvas,
      { x: 260, y: 140, width: 200, height: 40 },
      0,
      1,
    );
  });

  it('選んだあとのスクロールで要素が隠れていたら、見える所まで戻してから描く', async () => {
    const element = setPage(TARGET);
    element.setAttribute('data-box', '400 2000 200 40');
    const scroll = vi.fn(() =>
      element.setAttribute('data-box', '400 380 200 40'),
    );
    element.scrollIntoView = scroll;
    await drawElement(element);
    expect(scroll).toHaveBeenCalledOnce();
    expect(drawOutline).toHaveBeenCalledExactlyOnceWith(
      expect.any(HTMLCanvasElement),
      { x: 260, y: 140, width: 200, height: 40 },
      0,
      1,
    );
  });

  it('画面に出せない要素は、描かずに失敗にする', async () => {
    const element = setPage(TARGET);
    element.setAttribute('data-box', '400 2000 200 40');
    element.scrollIntoView = vi.fn();
    await expect(drawElement(element)).rejects.toThrow(
      '要素が画面に見えていません',
    );
    expect(domToCanvas).not.toHaveBeenCalled();
  });

  it('大きな画面では、画面全体が1600万画素に収まる細かさで描く', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
      4000,
    );
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
      2000,
    );
    await drawElement(setPage(TARGET));
    expect(getOptions().scale).toBeCloseTo(Math.SQRT2);
    vi.unstubAllGlobals();
  });

  it('画面をスクロールした分だけ、ページをずらして置く', async () => {
    const element = setPage(TARGET);
    document.body.setAttribute('data-box', '0 -600 1000 3000');
    await drawElement(element);
    document.body.removeAttribute('data-box');
    expect(getOptions().style).toMatchObject({ top: '-600px', left: '0px' });
  });

  it.each([
    ['1行の入力欄', '<input value="秘密">'],
    ['複数行の入力欄', '<textarea>秘密</textarea>'],
    ['選択欄', '<select><option selected>秘密</option></select>'],
    ['編集できる領域', '<div contenteditable="true"><p>秘密</p></div>'],
    ['部品の選択欄の値', '<span data-part="value-text">秘密</span>'],
    ['書いた内容を映した場所', '<div data-user-value><b>秘密</b></div>'],
  ])('要素の隣に写る%sは、複製から中身を消し、画面の要素は変えない', async (_name, html) => {
    const element = setPage(`${TARGET}${html}`);
    const before = document.body.innerHTML;
    await drawElement(element);

    const cloned = cloneAsLibrary(document.body);
    expect(cloned.innerHTML).not.toContain('秘密');
    expect(cloned.innerHTML).toContain('残り3席');
    expect(document.body.innerHTML).toBe(before);
  });

  it('範囲の外の要素は、並びを保つ箱だけを残して中身を省く', async () => {
    await drawElement(
      setPage(
        `<div><div id="far" data-box="0 700 1000 50"><div data-box="0 700 1000 50">遠い</div></div>${TARGET}</div>`,
      ),
    );
    const cloned = cloneAsLibrary(document.body);
    expect(cloned.querySelector('#far')).not.toBeNull();
    expect(cloned.textContent).toBe('残り3席');
  });

  it('範囲の外の要素からはみ出して写る部品と、文の途中の文字は省かない', async () => {
    await drawElement(
      setPage(
        `<div data-box="0 0 0 0"><div data-box="500 300 20 20">浮く部品</div></div><span data-box="0 700 50 20">行の中</span>${TARGET}`,
      ),
    );
    const text = cloneAsLibrary(document.body).textContent;
    expect(text).toContain('浮く部品');
    expect(text).toContain('行の中');
  });

  it('図形の中は、置き場所によらず省かない', async () => {
    await drawElement(
      setPage(
        `<svg data-box="400 300 24 24"><defs data-box="0 0 0 0"><stop data-box="0 0 0 0"></stop></defs></svg>${TARGET}`,
      ),
    );
    expect(
      cloneAsLibrary(document.body).querySelector('defs > stop'),
    ).not.toBeNull();
  });

  it('張り付いている部品は、見えている位置に動かして描く', async () => {
    const element = setPage(
      `<nav style="position: sticky"><b>目次</b></nav>${TARGET}`,
    );
    const nav = find('nav');
    vi.spyOn(nav, 'getBoundingClientRect').mockImplementation(
      () =>
        new DOMRect(
          0,
          find('nav').getAttribute('style')?.includes('sticky') ? 200 : 50,
          100,
          40,
        ),
    );
    await drawElement(element);
    const cloned = cloneAsLibrary(document.body).querySelector('nav');
    expect(cloned?.style.position).toBe('relative');
    expect(cloned?.style.inset).toBe('150px auto auto 0px');
  });

  it('長辺が2000pxを超えないように描く', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const canvas = await drawElement(
      setPage('<main id="t" data-box="0 0 1000 800"></main>'),
    );
    expect(getOptions().scale).toBe(2);
    expect(canvas.width).toBe(2000);
    vi.unstubAllGlobals();
  });

  it('開き直した送るダイアログと、その背景は描かない', async () => {
    await drawElement(
      setPage(
        `<div data-part="backdrop"></div><div data-part="positioner">送る</div>${TARGET}`,
      ),
    );
    expect(cloneAsLibrary(document.body).textContent).toBe('残り3席');
  });

  it('写る要素の文字に使うフォントだけを埋め込む', async () => {
    vi.mocked(readUsedFontCss).mockResolvedValue('@font-face {}');
    const element = setPage(
      `<p id="far" data-box="0 700 1000 50">遠い</p>${TARGET}`,
    );
    await drawElement(element);
    expect(getOptions().font).toEqual({ cssText: '@font-face {}' });
    const [elements] = vi.mocked(readUsedFontCss).mock.lastCall ?? [[]];
    expect([...elements]).toContain(element);
    expect([...elements]).not.toContain(find('#far'));
  });

  it('埋め込むフォントが無いときは、フォントを取りに行かない', async () => {
    await drawElement(setPage(TARGET));
    expect(getOptions().font).toBe(false);
  });

  it('画面の見た目が落ち着いてから描く', async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    vi.mocked(waitForSettledStyle).mockReturnValue(promise);
    const drawing = drawElement(setPage(TARGET));
    await vi.waitFor(() => expect(waitForSettledStyle).toHaveBeenCalled());
    expect(createContext).not.toHaveBeenCalled();
    resolve();
    await drawing;
    expect(domToCanvas).toHaveBeenCalledOnce();
  });

  it('何も描けていない画像は、失敗にする', async () => {
    mockCanvas(0);
    await expect(drawElement(setPage(TARGET))).rejects.toThrow(
      '何も描けませんでした',
    );
  });
});
