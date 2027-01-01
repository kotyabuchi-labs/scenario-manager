import { unconfirmedMessage } from '@/lib/saveFailureMessage';

/** 既読にできなかったとき（read.error-message）、画面の上部に出す文言（通知の画面とベルのパネルで共通）。 */
export const READ_ERROR_MESSAGE = '通知を既読にできませんでした';

/** 送り直しても、既読にできたか分からないままのときの文言（通知の画面とベルのパネルで共通）。 */
export const READ_UNCONFIRMED_MESSAGE =
  unconfirmedMessage('通知を既読にできた');

/** 既読にする操作の名前。やり直したときに、通知の画面とベルのパネルのどちらの失敗も消えるようにそろえる。 */
export const readOperation = (target: string) => `notification-read:${target}`;
