import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ChannelType,
  InteractionContextType,
  PermissionFlagsBits,
  type RESTPutAPIApplicationCommandsJSONBody,
} from 'discord-api-types/v10';

export const SETUP_COMMAND_NAME = 'setup';
export const SETUP_OPTION_NOTIFY_CHANNEL = 'notify_channel';
export const SETUP_OPTION_REMINDER = 'reminder';
export const CHANNELS_COMMAND_NAME = 'channels';
export const CHANNELS_OPTION_SESSION = 'session';
export const CHANNELS_OPTION_TEMPLATE = 'template';
export const CHANNELS_DELETE_COMMAND_NAME = 'channels-delete';
export const CHANNELS_DELETE_OPTION_SESSION = 'session';

/**
 * グローバルに登録するスラッシュコマンド一覧。変えると、Bot を出したあとの定期処理が登録し直す（registration.ts）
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
        description:
          'チャンネル構成（名前で検索。省くとセッションで選んだ構成、無ければ標準）',
        type: ApplicationCommandOptionType.String,
        // 自分のテンプレートも候補に出すため、選択肢は実行時に返す
        autocomplete: true,
        required: false,
      },
    ],
  },
  {
    name: CHANNELS_DELETE_COMMAND_NAME,
    type: ApplicationCommandType.ChatInput,
    description:
      'このサーバーに作成したセッション用のチャンネルを削除します（GM・作成者のみ）',
    // 「チャンネルの管理」権限が無い主催者も消せるので、表示を絞らない（主催者かは実行時に確認する）
    contexts: [InteractionContextType.Guild],
    options: [
      {
        name: CHANNELS_DELETE_OPTION_SESSION,
        description: 'チャンネルを削除するセッション（名前で検索）',
        type: ApplicationCommandOptionType.String,
        autocomplete: true,
        required: true,
      },
    ],
  },
];
