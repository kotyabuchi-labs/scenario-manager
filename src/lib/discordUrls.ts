import { isNil } from 'ramda';

/** Discord のチャンネルを開く URL */
export const discordChannelUrl = (guildId: string, channelId: string) =>
  `https://discord.com/channels/${guildId}/${channelId}` as const;

type BotAuthorizationInput = {
  applicationId: string;
  /** Bot に付ける権限（ビットの合計） */
  permissions: bigint;
  /** 権限を足すサーバー。null なら、追加するサーバーを Discord の画面で選ぶ */
  guildId: string | null;
};

/** Bot をサーバーに追加する、または追加済みのサーバーで権限を足すための URL */
export const botAuthorizationUrl = ({
  applicationId,
  permissions,
  guildId,
}: BotAuthorizationInput): string => {
  const params = new URLSearchParams({
    client_id: applicationId,
    scope: 'bot applications.commands',
    permissions: permissions.toString(),
    ...(isNil(guildId)
      ? {}
      : { guild_id: guildId, disable_guild_select: 'true' }),
  });
  return `https://discord.com/oauth2/authorize?${params}`;
};
