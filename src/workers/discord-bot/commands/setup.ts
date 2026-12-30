import {
  type APIApplicationCommandInteractionDataOption,
  type APIChatInputApplicationCommandInteraction,
  type APIInteractionResponse,
  ApplicationCommandOptionType,
  PermissionFlagsBits,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { saveGuildSettings } from '../guildRepository';
import { ephemeral } from '../responses';
import {
  SETUP_OPTION_NOTIFY_CHANNEL,
  SETUP_OPTION_REMINDER,
} from './definitions';

import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/**
 * 実行者がサーバー管理権限を持つか。
 * default_member_permissions はサーバー側の連携設定で上書きできるため、ここでも確認する。
 */
const canManageGuild = (permissions: string): boolean => {
  const bits = BigInt(permissions);
  const required =
    PermissionFlagsBits.ManageGuild | PermissionFlagsBits.Administrator;
  return (bits & required) !== BigInt(0);
};

const findOption = (
  options: APIApplicationCommandInteractionDataOption[] | undefined,
  name: string,
) => options?.find((option) => option.name === name);

/**
 * /setup: このサーバーの通知先チャンネルとリマインド有無を保存する
 */
export const handleSetupCommand = async (
  interaction: APIChatInputApplicationCommandInteraction,
  env: DiscordBotEnv,
): Promise<APIInteractionResponse> => {
  const guildId = interaction.guild_id;
  const member = interaction.member;
  if (isNil(guildId) || isNil(member)) {
    return ephemeral('このコマンドはサーバー内で実行してください。');
  }
  if (!canManageGuild(member.permissions)) {
    return ephemeral(
      'このコマンドは「サーバー管理」権限を持つ人だけが実行できます。',
    );
  }

  const channelOption = findOption(
    interaction.data.options,
    SETUP_OPTION_NOTIFY_CHANNEL,
  );
  if (channelOption?.type !== ApplicationCommandOptionType.Channel) {
    return ephemeral('通知先チャンネルを指定してください。');
  }
  const reminderOption = findOption(
    interaction.data.options,
    SETUP_OPTION_REMINDER,
  );
  // 省略時は保存対象に含めず、既存の設定（新規なら既定値: 送る）を維持する
  const isReminderEnabled =
    reminderOption?.type === ApplicationCommandOptionType.Boolean
      ? reminderOption.value
      : undefined;

  const result = await saveGuildSettings(env, {
    guild_id: guildId,
    notify_channel_id: channelOption.value,
    configured_by_discord_id: member.user.id,
    ...(isNil(isReminderEnabled)
      ? {}
      : { is_reminder_enabled: isReminderEnabled }),
  });
  if (!result.success) {
    logger.error`サーバー設定の保存に失敗: ${result.error}`;
    return ephemeral(
      'サーバーの設定を保存できませんでした。時間をおいてもう一度お試しください。',
    );
  }

  const reminderLabel = isNil(isReminderEnabled)
    ? '変更なし'
    : isReminderEnabled
      ? '送る'
      : '送らない';
  return ephemeral(
    [
      '設定しました。',
      `通知先: <#${channelOption.value}>`,
      `リマインド: ${reminderLabel}`,
      '※ Bot に通知先チャンネルの「閲覧」と「メッセージ送信」の権限が必要です。',
    ].join('\n'),
  );
};
