import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { err, type Result } from '@/types/result';

import type { SessionChannelsService } from '@/workers/discord-bot';
import type {
  ChannelError,
  GuildChoicesPage,
} from '@/workers/discord-bot/channels/types';

const logger = getAppLogger(['app', 'discord']);

type CloudflareEnv = {
  DISCORD_BOT?: SessionChannelsService;
};

const findBot = (): SessionChannelsService => {
  const bot = (getCloudflareContext().env as CloudflareEnv).DISCORD_BOT;
  if (isNil(bot)) throw new Error('Bot との結び付けがありません');
  return bot;
};

/** Bot を呼び出せなかったこと。原因は呼び出し側でログに残す */
const BOT_UNREACHABLE: ChannelError = {
  code: 'UNAVAILABLE',
  message: 'Bot を呼び出せませんでした',
};

/**
 * 頼まれているチャンネルの削除を、すぐに Bot に始めさせる。
 * 呼び出せなくても、依頼は DB に残っていて Bot の1分ごとの処理が消すので、失敗を返さない
 */
export const startChannelDeletion = async (
  sessionId: string,
): Promise<void> => {
  try {
    const bot = findBot();
    await bot.startRequestedDeletion(sessionId);
  } catch (e) {
    logger.warn`Bot を呼び出せなかった（1分ごとの処理が削除する。sessionId: ${sessionId}）: ${e}`;
  }
};

/** チャンネルの作成先の候補を、1ページ分 Bot に聞く */
export const listGuildChoices = async (
  appUserId: string,
  cursor: string | null,
): Promise<Result<GuildChoicesPage, ChannelError>> => {
  try {
    const bot = findBot();
    return await bot.listGuildChoices(appUserId, cursor);
  } catch (e) {
    logger.error`作成先のサーバーを Bot に聞けなかった: ${e}`;
    return err(BOT_UNREACHABLE);
  }
};
