import { isNil } from 'ramda';

import {
  FEEDBACK_ELEMENT_LABEL_MAX_LENGTH,
  FEEDBACK_ELEMENT_SELECTOR_MAX_LENGTH,
  FeedbackElementKinds,
} from '@/lib/feedbackElement';

import type { FeedbackElement } from '../schema';

export type ElementDescription = Omit<FeedbackElement, 'image'>;

export type DescribedElement = {
  element: Element;
  description: ElementDescription;
};

const CONTROL_SELECTOR = 'a[href], button, [role="button"], [role="link"]';

/**
 * 利用者が書いた文字・選んだ値が入る部品。Ark の Select は、選んだ値を value-text に文字で出す。
 * 入力中の内容を映す写しやプレビューは、見分けられるように data-user-value を付ける。
 * 画像にするときは親から離れた要素ごとに当てるので、親子の関係を使わない。
 */
export const USER_VALUE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-part="value-text"], [data-user-value]';

const UNREADABLE_SELECTOR = `${USER_VALUE_SELECTOR}, script, style, [hidden]`;

/** 上から順に当てはめる（選択欄の button は role="combobox" なので、入力欄を先に見る） */
const KIND_SELECTORS = [
  [
    FeedbackElementKinds.INPUT.value,
    'input:not([type="button"], [type="submit"], [type="reset"], [type="image"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="textbox"], [role="searchbox"], [role="spinbutton"], [role="slider"]',
  ],
  [
    FeedbackElementKinds.BUTTON.value,
    'button, input, summary, [role="button"]',
  ],
  [FeedbackElementKinds.LINK.value, 'a[href], [role="link"]'],
  [
    FeedbackElementKinds.HEADING.value,
    'h1, h2, h3, h4, h5, h6, [role="heading"]',
  ],
  [
    FeedbackElementKinds.IMAGE.value,
    'img, svg, picture, canvas, video, [role="img"]',
  ],
] as const;

/** 押した場所の要素から、選ぶ要素を決める。ボタンやリンクの中なら、そのボタンやリンクにする */
export const findPickTarget = (element: Element): Element =>
  element.closest(CONTROL_SELECTOR) ?? element.closest('svg') ?? element;

const collapseSpaces = (text: string) => text.replace(/\s+/g, ' ').trim();

const hasOwnText = (element: Element) =>
  Array.from(element.childNodes).some(
    (node) =>
      node.nodeType === Node.TEXT_NODE &&
      collapseSpaces(node.textContent ?? '') !== '',
  );

const findKind = (element: Element): ElementDescription['kind'] => {
  const matched = KIND_SELECTORS.find(([, selector]) =>
    element.matches(selector),
  );
  if (!isNil(matched)) return matched[0];
  return hasOwnText(element)
    ? FeedbackElementKinds.TEXT.value
    : FeedbackElementKinds.AREA.value;
};

const isHidden = (element: Element) =>
  getComputedStyle(element).display === 'none';

/** 絵文字を途中で切らないよう、文字ごとに分けて数える */
const truncateLabel = (text: string) =>
  [...text].slice(0, FEEDBACK_ELEMENT_LABEL_MAX_LENGTH).join('');

/** 画面に出ている文字の先頭。入力欄に書いた文字と、選択欄で選んだ値は含めない */
const readVisibleText = (element: Element): string => {
  if (element.matches(UNREADABLE_SELECTOR)) return '';

  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) =>
      node instanceof Element &&
      (node.matches(UNREADABLE_SELECTOR) || isHidden(node))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  );
  let text = '';
  while (!isNil(walker.nextNode())) {
    const { currentNode } = walker;
    if (currentNode.nodeType !== Node.TEXT_NODE) continue;
    text = collapseSpaces(`${text} ${currentNode.textContent ?? ''}`);
    // 画面全体のような大きい要素を、終わりまで読まない
    if (text !== truncateLabel(text)) break;
  }
  return text;
};

export const readAttribute = (element: Element, name: string) =>
  collapseSpaces(element.attributes.getNamedItem(name)?.value ?? '');

/** 編集できる領域などの中か。中の要素は、そのものが利用者の書いた内容になる */
export const isInsideUserValue = (element: Element) =>
  !isNil(element.parentElement?.closest(USER_VALUE_SELECTOR));

const findLabel = (element: Element): string | null => {
  if (isInsideUserValue(element)) return null;

  const label =
    readAttribute(element, 'aria-label') ||
    readAttribute(element, 'alt') ||
    readVisibleText(element) ||
    readAttribute(element, 'placeholder');
  return label === '' ? null : truncateLabel(label);
};

/** React と Ark が付ける id（_r_1_ を含む）は、開くたびに変わるので使わない */
const isStableId = (id: string) =>
  /^[A-Za-z][\w-]{0,99}$/.test(id) && !id.includes('_r_');

const toSelectorSegment = (element: Element) => {
  const { localName, parentElement } = element;
  const sameTags = Array.from(parentElement?.children ?? []).filter(
    (sibling) => sibling.localName === localName,
  );
  return sameTags.length > 1
    ? `${localName}:nth-of-type(${sameTags.indexOf(element) + 1})`
    : localName;
};

const SEPARATOR = ' > ';

/** 決まった id のある要素か body から、選んだ要素までの道筋 */
const listSelectorPath = (element: Element): string[] => {
  if (isStableId(element.id)) return [`#${element.id}`];
  const { parentElement } = element;
  const segment = toSelectorSegment(element);
  return isNil(parentElement) || parentElement === document.documentElement
    ? [segment]
    : [...listSelectorPath(parentElement), segment];
};

const buildSelector = (element: Element): string => {
  const segments = listSelectorPath(element);
  // 長すぎると投稿ごと拒否されるので、外側の要素から省く
  while (
    segments.length > 1 &&
    segments.join(SEPARATOR).length > FEEDBACK_ELEMENT_SELECTOR_MAX_LENGTH
  ) {
    segments.shift();
  }
  return segments.join(SEPARATOR);
};

/** 要素の位置と大きさ。見えている範囲の左上から測る */
export const measureElement = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return {
    positionX: Math.round(x),
    positionY: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
};

/** いまの要素の情報 */
export const describeElement = (element: Element): ElementDescription => ({
  label: findLabel(element),
  kind: findKind(element),
  selector: buildSelector(element),
  ...measureElement(element),
});
