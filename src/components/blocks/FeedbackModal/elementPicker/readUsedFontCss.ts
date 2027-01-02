import { isNil } from 'ramda';

import { readAttribute } from './describeElement';

/** フォントの取得を待つ上限（ミリ秒） */
const FONT_TIMEOUT = 3000;
const URL_PATTERN = /url\("?([^")]+)"?\)/;

/** ほかのサイトの CSS は、ブラウザーが中を読ませない */
const isReadable = ({ href }: CSSStyleSheet) =>
  isNil(href) || new URL(href).origin === window.location.origin;

const listFontFaceRules = (rules: CSSRuleList): CSSFontFaceRule[] =>
  Array.from(rules).flatMap((rule) => {
    if (rule instanceof CSSFontFaceRule) return [rule];
    return rule instanceof CSSGroupingRule
      ? listFontFaceRules(rule.cssRules)
      : [];
  });

/** 同じ書体でも、受け持つ文字の範囲ごとにファイルが分かれている */
const toFaceKey = (family: string, unicodeRange: string) =>
  `${family.replaceAll(/["']/g, '')}|${unicodeRange}`;

/** 要素がじかに持つ文字。入力欄の例文は、文字としては読めないので足す */
const readOwnText = (element: Element) =>
  [
    readAttribute(element, 'placeholder'),
    ...Array.from(element.childNodes, (node) =>
      node instanceof Text ? node.data : '',
    ),
  ].join('');

/** 書体の指定ごとに、その書体で出ている文字を集める */
const groupTextByFamily = (elements: Iterable<Element>) => {
  const texts = new Map<string, string>();
  for (const element of elements) {
    const text = readOwnText(element);
    if (text === '') continue;
    const { fontFamily } = getComputedStyle(element);
    texts.set(fontFamily, `${texts.get(fontFamily) ?? ''}${text}`);
  }
  return texts;
};

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** フォントのファイルを CSS の中に埋め込む。取れなければ、そのフォントを使わずに描く */
const embedFontFile = async (rule: CSSFontFaceRule): Promise<string> => {
  const url = URL_PATTERN.exec(rule.style.getPropertyValue('src'))?.[1];
  if (isNil(url)) return '';
  try {
    // biome-ignore lint/plugin: アプリの API ではなく、画面が読み込んでいるフォントの CSS を読む
    const response = await fetch(
      new URL(url, rule.parentStyleSheet?.href ?? document.baseURI),
      { signal: AbortSignal.timeout(FONT_TIMEOUT) },
    );
    if (!response.ok) return '';
    const dataUrl = await toDataUrl(await response.blob());
    return rule.cssText.replace(URL_PATTERN, `url("${dataUrl}")`);
  } catch {
    return '';
  }
};

/**
 * 要素に出ている文字に使うフォントを、画像に埋め込める CSS にする。
 * 日本語のフォントは100個を超えるファイルに分かれているので、文字の分だけを選ぶ。
 */
export const readUsedFontCss = async (
  elements: Iterable<Element>,
): Promise<string> => {
  // 読み込めない書体があっても、ほかの書体で描く
  const loaded = await Promise.allSettled(
    Array.from(groupTextByFamily(elements), ([fontFamily, text]) =>
      document.fonts.load(`16px ${fontFamily}`, text),
    ),
  );
  const faces = loaded.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );
  const used = new Set(
    faces.map(({ family, unicodeRange }) => toFaceKey(family, unicodeRange)),
  );
  const rules = Array.from(document.styleSheets)
    .filter(isReadable)
    .flatMap(({ cssRules }) => listFontFaceRules(cssRules))
    .filter(({ style }) =>
      used.has(
        toFaceKey(
          style.getPropertyValue('font-family'),
          style.getPropertyValue('unicode-range'),
        ),
      ),
    );
  return (await Promise.all(rules.map(embedFontFile))).join('\n');
};
