import { toScreenPath } from './screenPath';

/**
 * Next.js から移した画面。src/app に page.spa.tsx を置くと、ここに載る。
 * 画面ごとの登録は無い（next.config.ts の書き換えも、同じファイルの一覧から作る）。
 */
const pages = import.meta.glob('../app/**/page.spa.tsx');

const patterns = Object.keys(pages).map(
  (file) =>
    new RegExp(
      `^${toScreenPath(file.replace('../app/', '')).replace(/:[^/]+/g, '[^/]+')}/?$`,
    ),
);

/** 画面の中だけで移れる（ページ全体を読み込み直さない）行き先か。 */
export const isMovedScreen = (pathname: string) =>
  patterns.some((pattern) => pattern.test(pathname));
