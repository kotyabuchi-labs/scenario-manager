/**
 * チャンネルの同期・削除を走らせる Cron（wrangler.jsonc の triggers.crons と一致させる）。
 * 通知とは別の実行にして、それぞれがサブリクエスト上限（50/回）を丸ごと使えるようにする。
 * Worker のエントリから定数を export すると実行環境に誤解されるため別ファイルに置く
 */
export const CHANNEL_MAINTENANCE_CRON = '5,15,25,35,45,55 * * * *';

/**
 * プッシュ通知を送り、頼まれたチャンネルの削除のうち残っている分を拾う Cron。
 * サブリクエスト上限は2つの仕事で分け合う。どちらも無い回は、DB を1回ずつ読むだけで終わる
 */
export const EVERY_MINUTE_CRON = '* * * * *';
