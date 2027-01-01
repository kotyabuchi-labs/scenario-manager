import { atom } from 'jotai';

/** ScreenCoverMark を置いたダイアログのうち、閉じる動きの途中を含めて画面を覆っているものの数 */
export const screenCoverCountAtom = atom(0);

/** 覆い始めたら 1、覆い終えたら -1 を足す。台帳の抽出器が操作を追えるよう、書き込み専用にする */
export const addScreenCoverAtom = atom(null, (_get, set, change: 1 | -1) =>
  set(screenCoverCountAtom, (count) => count + change),
);
