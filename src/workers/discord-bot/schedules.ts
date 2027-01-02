import { fromEpochMs } from '@/lib/dateTime';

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

/**
 * 1日1回だけ行う仕事を、CHANNEL_MAINTENANCE_CRON のどの回で行うか（日本時間の 4:05）。
 * 無料プランの Cron の本数を増やさないため、専用の Cron は作らない
 */
const DAILY_RUN_UTC = { hour: 19, minute: 5 };

/** scheduledTime（Cron が予定した時刻）が、1日1回の仕事を行う回か */
export const isDailyRun = (scheduledTime: number): boolean => {
  const scheduled = fromEpochMs(scheduledTime);
  return (
    scheduled.getUTCHours() === DAILY_RUN_UTC.hour &&
    scheduled.getUTCMinutes() === DAILY_RUN_UTC.minute
  );
};
