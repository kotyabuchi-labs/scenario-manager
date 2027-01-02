import { useEffect } from 'react';
import { atom, useSetAtom } from 'jotai';
import { isNil } from 'ramda';

/** 最後に出した画面の題名 */
const shownTitleAtom = atom<string | null>(null);
/** 読み上げる文言 */
export const titleAnnouncementAtom = atom('');

const showTitleAtom = atom(null, (get, set, title: string) => {
  const previous = get(shownTitleAtom);
  // 最初の画面の題名は、ブラウザーが読み上げる
  if (!isNil(previous) && previous !== title) set(titleAnnouncementAtom, title);
  set(shownTitleAtom, title);
});

/** 画面の中身が出たあとに、その題名を読み上げで伝える。 */
export const useTitleAnnouncement = (pathname: string) => {
  const showTitle = useSetAtom(showTitleAtom);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 題名は document から読むので、画面が替わったことを依存で伝える
  useEffect(() => showTitle(document.title), [pathname, showTitle]);
};
