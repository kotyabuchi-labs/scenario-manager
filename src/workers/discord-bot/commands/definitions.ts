import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ChannelType,
  InteractionContextType,
  PermissionFlagsBits,
  type RESTPutAPIApplicationCommandsJSONBody,
} from 'discord-api-types/v10';

import {
  SESSION_CHANNEL_TEMPLATE_IDS,
  SESSION_CHANNEL_TEMPLATES,
} from '../channels/templates';

export const SETUP_COMMAND_NAME = 'setup';
export const SETUP_OPTION_NOTIFY_CHANNEL = 'notify_channel';
export const SETUP_OPTION_REMINDER = 'reminder';
export const CHANNELS_COMMAND_NAME = 'channels';
export const CHANNELS_OPTION_SESSION = 'session';
export const CHANNELS_OPTION_TEMPLATE = 'template';

/**
 * グローバルに登録するスラッシュコマンド一覧（register-commands で一括登録）
 */
export const COMMAND_DEFINITIONS: RESTPutAPIApplicationCommandsJSONBody = [
  {
    name: SETUP_COMMAND_NAME,
    type: ApplicationCommandType.ChatInput,
    description: 'シナプレ管理くんの通知先などをこのサーバーに設定します',
    // サーバー管理権限を持つ人だけに表示・実行を許可する
    default_member_permissions: PermissionFlagsBits.ManageGuild.toString(),
    contexts: [InteractionContextType.Guild],
    options: [
      {
        name: SETUP_OPTION_NOTIFY_CHANNEL,
        description: '新着シナリオなどを投稿するチャンネル',
        type: ApplicationCommandOptionType.Channel,
        channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement],
        required: true,
      },
      {
        name: SETUP_OPTION_REMINDER,
        description:
          'セッション用チャンネルにリマインドを投稿するか（チャンネル自動作成で使用。既定: 投稿する）',
        type: ApplicationCommandOptionType.Boolean,
        required: false,
      },
    ],
  },
  {
    name: CHANNELS_COMMAND_NAME,
    type: ApplicationCommandType.ChatInput,
    description:
      'セッション用のカテゴリとチャンネルをこのサーバーに作成します（GM・作成者のみ）',
    // 「チャンネルの管理」権限を持つ人だけに表示する（実行時にも確認する）
    default_member_permissions: PermissionFlagsBits.ManageChannels.toString(),
    contexts: [InteractionContextType.Guild],
    options: [
      {
        name: CHANNELS_OPTION_SESSION,
        description: 'チャンネルを作るセッション（名前で検索）',
        type: ApplicationCommandOptionType.String,
        autocomplete: true,
        required: true,
      },
      {
        name: CHANNELS_OPTION_TEMPLATE,
        description: 'チャンネル構成（既定: 標準）',
        type: ApplicationCommandOptionType.String,
        required: false,
        choices: SESSION_CHANNEL_TEMPLATE_IDS.map((id) => ({
          name: SESSION_CHANNEL_TEMPLATES[id].label,
          value: id,
        })),
      },
    ],
  },
];
