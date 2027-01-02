import { isNil, sortBy } from 'ramda';

import { listScreenPaths } from './screenPath';

/**
 * Next.js から移した画面。src/app に page.spa.tsx を置くと、ここに載る。
 * 画面ごとの登録は無い（next.config.ts の書き換えも、同じファイルの一覧から作る）。
 */
const pages = Object.keys(import.meta.glob('../app/**/page.spa.tsx'));
const moved = listScreenPaths(
  pages.map((file) => file.replace('../app/', '')),
  'page.spa.tsx',
);
/** まだ移していない画面。ビルドのときに vite.config.ts が書き込む */
const unmoved = (process.env.UNMOVED_SCREENS ?? '').split(' ').filter(Boolean);

type Screen = { path: string; isMoved: boolean };

/** `/sessions/new` を `/sessions/:id` より先に当てる（Next.js と同じ順番） */
export const createScreens = (screens: Screen[]) =>
  sortBy(({ path }) => path.replaceAll(':', '\uffff'), screens).map(
    ({ path, isMoved }) => ({
      isMoved,
      pattern: new RegExp(`^${path.replace(/:[^/]+/g, '[^/]+')}/?$`),
    }),
  );

const screens = createScreens([
  ...moved.map((path) => ({ path, isMoved: true })),
  ...unmoved.map((path) => ({ path, isMoved: false })),
]);

/** 画面の中だけで移れる（ページ全体を読み込み直さない）行き先か。 */
export const isMovedScreen = (
  pathname: string,
  candidates = screens,
): boolean => {
  const screen = candidates.find(({ pattern }) => pattern.test(pathname));
  return !isNil(screen) && screen.isMoved;
};
