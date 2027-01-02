import { unstable_rethrow } from 'next/navigation';

import { ok, type Result } from '@/types/result';

/**
 * 成功すると redirect する Server Action を送る。
 * redirect は画面を移す合図として投げられるので、confirmSave が失敗と取り違えないよう、成功の値として返す。
 * 呼ぶ側は後始末をしてから、受け取った値を unstable_rethrow に渡して画面を移す。
 */
export const settleRedirect = async <Failure>(
  action: Promise<Result<void, Failure>>,
): Promise<Result<unknown, Failure>> => {
  try {
    return await action;
  } catch (error) {
    try {
      unstable_rethrow(error);
    } catch (redirectSignal) {
      return ok(redirectSignal);
    }
    throw error;
  }
};
