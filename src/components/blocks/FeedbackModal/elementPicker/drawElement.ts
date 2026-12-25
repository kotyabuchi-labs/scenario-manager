import { domToCanvas } from 'modern-screenshot';
import { isNil } from 'ramda';

import { USER_VALUE_SELECTOR } from './describeElement';
import { DIALOG_SELECTOR } from './findElementAt';
import { readUsedFontCss } from './readUsedFontCss';
import { waitForSettledStyle } from './waitForSettledStyle';

type Size = { width: number; height: number };

/** 画像の長辺の上限（px） */
const MAX_SIDE = 2000;
/** 読み込めない画像などを待つ上限（ミリ秒） */
const RESOURCE_TIMEOUT = 3000;

/** 描く前の複製から、利用者が書いた文字と選んだ値を消す（画面の要素はそのまま） */
const clearUserValue = (cloned: Node) => {
  if (!(cloned instanceof Element) || !cloned.matches(USER_VALUE_SELECTOR)) {
    return;
  }
  if (cloned instanceof HTMLInputElement) cloned.defaultValue = '';
  cloned.replaceChildren();
};

/** 描くライブラリは単独の SVG に画面の CSS を写さないので、色と大きさを写した複製を作る */
const copyIcon = (icon: SVGSVGElement, { width, height }: Size) => {
  const { color, fill } = getComputedStyle(icon);
  const copied = document.importNode(icon, true);
  copied.setAttribute('width', String(width));
  copied.setAttribute('height', String(height));
  copied.style.color = color;
  copied.style.fill = fill;
  return copied;
};

/** 時間切れなどで何も描けなくても、ライブラリは成功として空の画像を返す */
const isBlank = (canvas: HTMLCanvasElement) => {
  const context = canvas.getContext('2d');
  if (isNil(context)) return true;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return !data.some((value, index) => index % 4 === 3 && value > 0);
};

/** 要素の、いまの見た目を描く。利用者が書いた文字と選んだ値は写さない。 */
export const drawElement = async (
  element: Element,
  size: Size,
): Promise<HTMLCanvasElement> => {
  const fontCss = await readUsedFontCss(element);
  await waitForSettledStyle(element);
  const canvas = await domToCanvas(
    element instanceof SVGSVGElement ? copyIcon(element, size) : element,
    {
      scale: Math.min(
        window.devicePixelRatio,
        MAX_SIDE / Math.max(size.width, size.height),
      ),
      timeout: RESOURCE_TIMEOUT,
      font: fontCss === '' ? false : { cssText: fontCss },
      features: { restoreScrollPosition: true },
      // 外側の要素の余白の指定は消され、段落や見出しの既定の余白に戻って文字がずれる
      style: { margin: '0' },
      filter: (node) =>
        !(node instanceof Element && node.matches(DIALOG_SELECTOR)),
      // onCloneNode は一番外側の要素でしか呼ばれず、中の入力欄に書いた文字が残る
      onCloneEachNode: clearUserValue,
    },
  );
  if (isBlank(canvas)) throw new Error('何も描けませんでした');
  return canvas;
};
