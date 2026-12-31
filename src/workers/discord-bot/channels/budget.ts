import { isRateLimited } from '../discordApi';

/**
 * 1回の処理で使うサブリクエスト（DB・Discord API 合計）の上限。
 * Workers 無料プランの上限（50/回）から、同じ回に行うコマンドの登録（最大2回）と余裕を引いた値
 */
export const MAX_SUBREQUESTS = 45;
/**
 * 毎回必ず使う DB 呼び出し: 記録の取得・作成中の記録の取得・セッション・参加者・日程・ユーザー・同期時刻の更新
 */
export const FIXED_DB_REQUESTS = 7;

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
