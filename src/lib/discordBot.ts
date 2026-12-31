import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';

import type { SessionChannelsService } from '@/workers/discord-bot';

const logger = getAppLogger(['app', 'discord']);

type CloudflareEnv = {
  DISCORD_BOT?: SessionChannelsService;
};

/**
 * 頼まれているチャンネルの削除を、すぐに Bot に始めさせる。
 * 呼び出せなくても、依頼は DB に残っていて Bot の1分ごとの処理が消すので、失敗を返さない
 */
export const startChannelDeletion = async (
  sessionId: string,
): Promise<void> => {
  try {
    const bot = (getCloudflareContext().env as CloudflareEnv).DISCORD_BOT;
    if (isNil(bot)) throw new Error('Bot との結び付けがありません');
    await bot.startRequestedDeletion(sessionId);
  } catch (e) {
    logger.warn`Bot を呼び出せなかった（1分ごとの処理が削除する。sessionId: ${sessionId}）: ${e}`;
  }
};
