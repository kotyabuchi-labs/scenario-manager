import { atom } from 'jotai';

/** ヘッダーの「フィードバックを送る」のダイアログが開いているか。一覧が空のときのボタンからも開く。 */
export const isFeedbackPostOpenAtom = atom(false);

export const setFeedbackPostOpenAtom = atom(
  null,
  (_get, set, isOpen: boolean) => {
    set(isFeedbackPostOpenAtom, isOpen);
  },
);
