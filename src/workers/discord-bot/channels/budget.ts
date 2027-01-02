import { isRateLimited } from '../discordApi';

/** Workers 無料プランで、1回の処理が外部（DB・Discord）を呼べる回数 */
const SUBREQUEST_LIMIT = 50;
/**
 * 定期処理の1回で使うサブリクエスト（DB・Discord API 合計）の上限。
 * Workers 無料プランの上限（50/回）から、同じ回に行うコマンドの登録（最大2回）と余裕を引いた値
 */
export const MAX_SUBREQUESTS = 45;
/**
 * 毎回必ず使う DB 呼び出し: 記録の取得・作成中の記録の取得・セッション・参加者・日程・ユーザー・同期時刻の更新
 */
export const FIXED_DB_REQUESTS = 7;

/** /channels の返信と、作成の材料・権限・作成中の記録（前の記録を取り直すときを含む）に使う回数 */
const CREATION_PREPARATION_REQUESTS = 12;
/**
 * 作成の処理で、チャンネルの作成と参加の確認に使える回数。
 * 準備のほかに、カテゴリの名前の記録・作成・ID の記録、完了の記録、失敗したときの記録で5回使う
 */
export const MAX_CREATION_REQUESTS =
  SUBREQUEST_LIMIT - CREATION_PREPARATION_REQUESTS - 5;
/** 作成の処理で参加を確かめる人数の上限。チャンネルが少ないときに、失敗したその場で片付ける回数を残す */
export const MAX_CHECKS_ON_CREATION = 16;
/**
 * 作らずに確認を返す処理で、参加を確かめる人数の上限。準備のほかに、作成中の記録の解放（1回やり直す）で2回使う。
 * 記録を取らないアプリからの確認は2回余るが、同じ人数にそろえる
 */
export const MAX_CONFIRMATION_CHECKS =
  SUBREQUEST_LIMIT - CREATION_PREPARATION_REQUESTS - 2;

/** サブリクエストの残り回数。レート制限に当たったら以降の Discord 操作をやめる */
type Budget = { remaining: number; isRateLimited: boolean };

/** 記録1件を処理した結果 */
type RecordOutcome =
  | 'unchanged'
  | 'synced'
  | 'deletionScheduled'
  | 'deleted'
  | 'deferred'
  | 'failed';

/** fixedRequests は、予算とは別に必ず使う呼び出しの数 */
export const createBudget = (
  fixedRequests: number = FIXED_DB_REQUESTS,
): Budget => ({
  remaining: MAX_SUBREQUESTS - fixedRequests,
  isRateLimited: false,
});

/** 予算内なら消費して true */
export const spend = (budget: Budget, cost: number): boolean => {
  if (budget.isRateLimited || cost > budget.remaining) return false;
  budget.remaining -= cost;
  return true;
};

/** Discord の失敗を見て、レート制限なら以降の操作を止める */
export const noteFailure = (budget: Budget, error: Error): void => {
  if (isRateLimited(error)) budget.isRateLimited = true;
};

export type { Budget, RecordOutcome };
