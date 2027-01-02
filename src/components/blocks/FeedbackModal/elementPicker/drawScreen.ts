import { createContext, domToCanvas } from 'modern-screenshot';
import { isNil } from 'ramda';

import { isOverlapping } from './captureRange';
import { USER_VALUE_SELECTOR } from './describeElement';
import { DIALOG_SELECTOR } from './findElementAt';
import { readUsedFontCss } from './readUsedFontCss';
import { readStickyOffsets } from './stickyOffsets';

import type { Box } from './captureRange';

/** 読み込めない画像などを待つ上限（ミリ秒） */
const RESOURCE_TIMEOUT = 3000;

/** 描く前の複製から、利用者が書いた文字と選んだ値を消す（画面の要素はそのまま） */
const clearUserValue = (cloned: Element) => {
  if (!cloned.matches(USER_VALUE_SELECTOR)) return;
  if (cloned instanceof HTMLInputElement) cloned.defaultValue = '';
  cloned.replaceChildren();
};

/** 中身を省くと大きさが変わり、並びがずれる部品か */
const isSizedByContent = (element: Element) =>
  ['inline', 'contents'].includes(getComputedStyle(element).display);

/** 写す範囲に出ている要素と、その外側の要素。送るダイアログは含めない */
const listShownElements = (range: Box): Set<Element> => {
  const shown = new Set<Element>();
  const visit = (element: Element): boolean => {
    if (element.matches(DIALOG_SELECTOR)) return false;
    // 図形の中は分けずに、まとめて写す
    const children =
      element instanceof SVGElement ? [] : Array.from(element.children);
    const hasShownChild = children.map(visit).includes(true);
    const isShown =
      hasShownChild || isOverlapping(element.getBoundingClientRect(), range);
    if (isShown) shown.add(element);
    return isShown;
  };
  visit(document.body);
  return shown;
};

/**
 * 範囲の外の要素は、並びが変わらないよう箱だけを残して中身を省く。
 * 画面全体を写すと、要素の数に応じて何秒もかかるため。
 */
const isDrawn = (node: Node, shown: Set<Element>) => {
  if (node instanceof Element && node.matches(DIALOG_SELECTOR)) return false;
  const { parentElement } = node;
  if (isNil(parentElement) || parentElement instanceof SVGElement) return true;
  return shown.has(parentElement) || isSizedByContent(parentElement);
};

/** 画面に見えているとおりに、画面全体の大きさで描く。range の外の中身は省く。 */
export const drawScreen = async (
  screen: Pick<Box, 'width' | 'height'>,
  range: Box,
  scale: number,
) => {
  const shown = listShownElements(range);
  const fontCss = await readUsedFontCss(shown);
  const { body } = document;
  const { top, left } = body.getBoundingClientRect();
  const stickyOffsets = readStickyOffsets(shown);
  // 複製には元の要素が渡されない。子を写し終えた順に呼ばれるので、写し始めた順に積んで対応させる
  const cloning: Node[] = [];

  const context = await createContext(body, {
    ...screen,
    scale,
    // まだ読み込んでいない画面の外の画像を待たない。写る画像は、描くときに取りに行く
    timeout: 1,
    autoDestruct: true,
    font: fontCss === '' ? false : { cssText: fontCss },
    features: { restoreScrollPosition: true },
    // 画面のスクロールの分だけ、ページをずらして置く
    style: {
      margin: '0',
      position: 'relative',
      inset: 'auto',
      top: `${top}px`,
      left: `${left}px`,
      overflow: 'visible',
    },
    filter: (node) => {
      const drawn = isDrawn(node, shown);
      if (drawn && node instanceof Element) cloning.push(node);
      return drawn;
    },
    // onCloneNode は一番外側の要素でしか呼ばれず、中の入力欄に書いた文字が残る
    onCloneEachNode: (cloned) => {
      const source = cloning.pop();
      if (!(cloned instanceof Element)) return;
      clearUserValue(cloned);
      if (!(cloned instanceof HTMLElement)) return;
      const offset =
        source instanceof Element ? stickyOffsets.get(source) : undefined;
      if (isNil(offset)) return;
      cloned.style.position = 'relative';
      cloned.style.inset = `${offset.y}px auto auto ${offset.x}px`;
    },
  });
  context.timeout = RESOURCE_TIMEOUT;
  return domToCanvas(context);
};
