import type { ChannelError, ChannelErrorCode } from './types';

export const fail = (
  code: ChannelErrorCode,
  message: string,
): ChannelError => ({ code, message });

export const INVALID_INPUT = fail(
  'INVALID_INPUT',
  '指定内容が正しくありません。',
);
export const DISCORD_NOT_LINKED = fail(
  'DISCORD_NOT_LINKED',
  'Discord アカウントが連携されていません。',
);
export const GUILD_FORBIDDEN = fail(
  'FORBIDDEN',
  'このサーバーで「チャンネルの管理」権限を持っていないため作成できません。',
);
