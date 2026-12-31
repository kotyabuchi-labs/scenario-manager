/**
 * チャンネルの同期・削除を走らせる Cron（wrangler.jsonc の triggers.crons と一致させる）。
 * 通知とは別の実行にして、それぞれがサブリクエスト上限（50/回）を丸ごと使えるようにする。
 * Worker のエントリから定数を export すると実行環境に誤解されるため別ファイルに置く
 */
export const CHANNEL_MAINTENANCE_CRON = '5,15,25,35,45,55 * * * *';

/** 頼まれたチャンネルの削除のうち、残っている分を拾う Cron。依頼が無い回は DB を1回読むだけで終わる */
export const REQUESTED_DELETION_CRON = '* * * * *';
