import { isNil } from 'ramda';

/** Discord のチャンネルを開く URL */
export const discordChannelUrl = (guildId: string, channelId: string) =>
  `https://discord.com/channels/${guildId}/${channelId}` as const;

/** Bot をサーバーに追加するときに、Discord に渡すもの */
type BotInvite = {
  applicationId: string;
  /** Bot に付ける権限（ビットの合計を10進で書いたもの） */
  permissions: string;
};

/**
 * Bot をサーバーに追加する、または追加済みのサーバーで権限を足すための URL。
 * guildId が null なら、追加するサーバーを Discord の画面で選ぶ
 */
export const botAuthorizationUrl = (
  invite: BotInvite,
  guildId: string | null,
) => {
  const params = new URLSearchParams({
    client_id: invite.applicationId,
    scope: 'bot applications.commands',
    permissions: invite.permissions,
    ...(isNil(guildId)
      ? {}
      : { guild_id: guildId, disable_guild_select: 'true' }),
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}` as const;
};

export type { BotInvite };
