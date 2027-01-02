import { isNil } from 'ramda';

import { RESEND_DELAYS_MS, RESEND_LIMIT_MS } from '@/lib/resendTiming';
import { type SaveFailure, settleSave } from '@/lib/saveFailureMessage';

import type { Result } from '@/types/result';

const wait = (ms: number) =>
  new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/**
 * 保存や削除を送る。通信が途切れて応答を受け取れなければ、少し待って同じものを裏で送り直す。
 * 済んでいる操作の送り直しは、受け取る側（actions.ts の処理）が成功として返す。
 * 送り直しても応答が無く、結果が分からないままのときは null を返す。
 *
 * send の引数（isResend）が true なら、前に送ったものが既に済んでいるかもしれない。
 * unconfirmedKey には、結果の分からない操作の名前（key）を残す。次に同じ操作を送るときは、
 * 1回目から送り直しとして扱う。画面ごとに useRef で1つ持つ。
 */
export const confirmSave = async <Failure extends SaveFailure, Saved = void>(
  unconfirmedKey: { current: string | null },
  key: string,
  send: (isResend: boolean) => Promise<Result<Saved, Failure>>,
): Promise<Result<Saved, Failure> | null> => {
  const isUnconfirmed = unconfirmedKey.current === key;
  unconfirmedKey.current = key;
  let deadline: number | null = null;
  for (const delay of [0, ...RESEND_DELAYS_MS]) {
    if (!isNil(deadline)) await wait(delay);
    const remaining = isNil(deadline) ? null : deadline - Date.now();
    if (!isNil(remaining) && remaining <= 0) return null;
    const isResend = isUnconfirmed || !isNil(deadline);
    const sent = settleSave(send(isResend));
    // 1回目の応答は待ち続け、途切れてからの送り直しだけに上限を設ける
    const answer = await (isNil(remaining)
      ? sent
      : Promise.race([sent, wait(remaining)]));
    if (!isNil(answer)) {
      // 送り直しが失敗しても、途切れた1回目が済んでいないとは限らないので、名前を残す
      if (answer.success || !isResend) unconfirmedKey.current = null;
      return answer;
    }
    deadline ??= Date.now() + RESEND_LIMIT_MS;
  }
  return null;
};

/**
 * 何度送っても結果が変わらない操作（目的の状態を送る切り替え、全体の置き換えなど）を送る。
 * 前に送ったかを区別しなくてよいので、結果の分からない操作の名前を残さない。
 */
export const confirmRepeatableSave = <
  Failure extends SaveFailure,
  Saved = void,
>(
  send: () => Promise<Result<Saved, Failure>>,
) => confirmSave({ current: null }, '', send);
