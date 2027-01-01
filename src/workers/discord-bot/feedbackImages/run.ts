import { findUnusedImages } from './findUnused';

import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/** ログに載せるキーの数。残りは件数だけを出す */
const MAX_LOGGED_KEYS = 100;

/**
 * どの投稿にも付いていないフィードバックの画像を数えて、ログに残す。画像は消さない。
 * 本番のログに出るのは warn 以上だけなので、0件のときも warn で出し、処理が動いたことを確かめられるようにする
 */
export const reportUnusedFeedbackImages = async (
  env: DiscordBotEnv,
  now: Date = new Date(),
): Promise<void> => {
  const found = await findUnusedImages(env, now);
  if (!found.success) {
    logger.error`使われていないフィードバックの画像を確かめられませんでした: ${found.error}`;
    return;
  }
  const { checked, unusedKeys, isTruncated } = found.data;
  logger.warn`使われていないフィードバックの画像: ${unusedKeys.length}件（調べた画像: ${checked}件） ${unusedKeys.slice(0, MAX_LOGGED_KEYS).join(' ')}`;
  // 残りの画像は翌日も調べられないので、失敗として残す
  if (isTruncated) {
    logger.error`フィードバックの画像が多く、1回ですべてを調べられませんでした`;
  }
};
