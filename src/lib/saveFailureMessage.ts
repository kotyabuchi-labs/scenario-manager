import type { ActionFailure } from '@/lib/actionFailure';
import type { CurrentUserFailure } from '@/lib/currentUser';
import type { Result } from '@/types/result';

/** 保存の失敗。利用者を確認できなかったときだけ reason を持つ。 */
export type SaveFailure = CurrentUserFailure | ActionFailure;

/**
 * 保存できなかったことを知らせる文。利用者を確認できなかったときは、その理由を続ける。
 * それ以外の失敗の文言は内部の事情を含みうるので出さない。
 */
export const saveFailureMessage = (summary: string, failure: SaveFailure) =>
  'reason' in failure ? `${summary}。${failure.message}` : summary;

/** 応答が途切れ、裏で送り直しても、できたかどうかが分からないままのときの文。done は「レビューを保存できた」「フォロワーを外せた」の形。 */
export const unconfirmedMessage = (done: string) =>
  `サーバーに接続できず、${done}か確認できませんでした`;

/** 送ったあとに通信が途切れ、保存できたかどうかが分からないときの文。 */
export const UNKNOWN_SAVE_OUTCOME =
  '結果を確認できませんでした。ページを再読み込みして確かめてください';

/** ログインしていないか、開いている間にログインが切れたための失敗か。 */
export const isLoginExpired = (failure: SaveFailure) =>
  'reason' in failure && failure.reason === 'unauthenticated';

/** 保存の結果。応答が届かず、保存されたか分からないときは null */
export const settleSave = async <Failure extends SaveFailure, Saved = void>(
  save: Promise<Result<Saved, Failure>>,
): Promise<Result<Saved, Failure> | null> => {
  try {
    return await save;
  } catch {
    return null;
  }
};
