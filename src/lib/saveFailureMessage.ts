import type { ActionFailure } from '@/lib/actionFailure';
import type { CurrentUserFailure } from '@/lib/currentUser';

/** 保存の失敗。利用者を確認できなかったときだけ reason を持つ。 */
export type SaveFailure = CurrentUserFailure | ActionFailure;

/**
 * 保存できなかったことを知らせる文。利用者を確認できなかったときは、その理由を続ける。
 * それ以外の失敗の文言は内部の事情を含みうるので出さない。
 */
export const saveFailureMessage = (summary: string, failure: SaveFailure) =>
  'reason' in failure ? `${summary}。${failure.message}` : summary;

/** ログインしていないか、開いている間にログインが切れたための失敗か。 */
export const isLoginExpired = (failure: SaveFailure) =>
  'reason' in failure && failure.reason === 'unauthenticated';
