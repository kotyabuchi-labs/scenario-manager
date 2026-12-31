import { isNotFound, listGuildChannels } from '../discordApi';

import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

/** 指定したチャンネルのうち、サーバーに残っているもの。Bot が外されるなどしてサーバーごと見えなければ、何も残っていない */
export const fetchRemainingChannelIds = async (
  env: DiscordBotEnv,
  guildId: string,
  channelIds: string[],
): Promise<Result<string[]>> => {
  const listed = await listGuildChannels(env, guildId);
  if (!listed.success) return isNotFound(listed.error) ? ok([]) : listed;
  const existing = new Set(listed.data.map(({ id }) => id));
  return ok(channelIds.filter((id) => existing.has(id)));
};
