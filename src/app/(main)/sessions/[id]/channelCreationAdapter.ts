import { isNil } from 'ramda';

import { CHANNEL_GUILDS_FAILED_MESSAGE } from './messages';

import { listGuildChoices } from '@/lib/discordBot';
import { err, ok, type Result } from '@/types/result';

import type { GuildChoice } from '@/workers/discord-bot/channels/types';
import type { ChannelGuilds } from '../interface';

/**
 * チャンネルの作成先の候補を、すべてのページの分まとめて返す。
 * 続きの位置は、参加していないサーバーの ID のことがあるので返さない
 */
export const getChannelGuilds = async (
  userId: string,
): Promise<Result<ChannelGuilds>> => {
  const guilds: GuildChoice[] = [];
  let cursor: string | null = null;
  while (true) {
    const page = await listGuildChoices(userId, cursor);
    if (!page.success) {
      return page.error.code === 'DISCORD_NOT_LINKED'
        ? ok({ status: 'unlinked' })
        : err(new Error(CHANNEL_GUILDS_FAILED_MESSAGE));
    }
    const { nextCursor, botInvite } = page.data;
    guilds.push(...page.data.guilds);
    if (isNil(nextCursor)) return ok({ status: 'linked', guilds, botInvite });
    cursor = nextCursor;
  }
};
