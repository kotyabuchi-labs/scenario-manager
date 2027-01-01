import { isEmpty, isNil, times } from 'ramda';

import { countPendingDeliveries } from './repository';

import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/** 1回の処理で送る数の上限。残りは次の回（1分後）に送る */
const MAX_DELIVERIES_PER_RUN = 20;
/**
 * 同時に送る数。呼んだ先の通信も、同時に開ける接続（6本）の枠を一緒に使う。
 * 枠が埋まると DB の呼び出しが待たされて時間切れになり、取り出した通知を戻せなくなる
 */
const MAX_CONCURRENT_DELIVERIES = 5;

/**
 * 送る予定の数だけ deliverNext を呼ぶ。1件の失敗でほかを止めない。
 * 使ったサブリクエストの数を返す（同じ回のほかの処理が、上限までの残りを知るため）
 */
export const runPushDeliveries = async (
  env: DiscordBotEnv,
  deliverNext: () => Promise<void>,
): Promise<number> => {
  // 鍵が無いまま取り出すと、送れないのに送ったことになる
  if (isNil(env.VAPID_PRIVATE_KEY) || isEmpty(env.VAPID_PRIVATE_KEY)) {
    logger.error`VAPID_PRIVATE_KEY が無いため、プッシュ通知を送れません`;
    return 0;
  }
  const pending = await countPendingDeliveries(env);
  if (!pending.success) {
    logger.error`送るプッシュ通知の数の取得に失敗: ${pending.error}`;
    return 1;
  }
  const count = Math.min(pending.data, MAX_DELIVERIES_PER_RUN);
  for (let done = 0; done < count; done += MAX_CONCURRENT_DELIVERIES) {
    const size = Math.min(count - done, MAX_CONCURRENT_DELIVERIES);
    const results = await Promise.allSettled(times(() => deliverNext(), size));
    for (const result of results) {
      if (result.status === 'rejected') {
        // 別の実行から届いた例外は、そのまま渡すと文が消える
        const { reason } = result;
        logger.error`プッシュ通知の送信で例外（送り直さない）: ${reason instanceof Error ? reason.message : reason}`;
      }
    }
  }
  return 1 + count;
};
