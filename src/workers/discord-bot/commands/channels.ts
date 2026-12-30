import {
  type APIApplicationCommandAutocompleteInteraction,
  type APIApplicationCommandInteractionDataOption,
  type APIChatInputApplicationCommandInteraction,
  type APIInteractionResponse,
  ApplicationCommandOptionType,
  InteractionResponseType,
  MessageFlags,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { templateIdSchema } from '../channels/schema';
import { createSessionChannels } from '../channels/service';
import { editOriginalResponse } from '../discordApi';
import { truncate } from '../notifications/format';
import { ephemeral } from '../responses';
import {
  fetchAppUserIdByDiscordId,
  fetchManagedSessions,
  fetchOwnTemplates,
} from './channelsRepository';
import {
  CHANNELS_OPTION_SESSION,
  CHANNELS_OPTION_TEMPLATE,
} from './definitions';

import { waitUntil } from 'cloudflare:workers';
import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';
import { getAppLogger } from '@/lib/logger';

import type { ChannelTemplatePresetId } from '@/lib/channelTemplates/presets';
import type {
  CreatedSessionChannels,
  CreateSessionChannelsInput,
} from '../channels/types';
import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);
/** オートコンプリートの候補名の上限（Discord の仕様） */
const CHOICE_NAME_MAX_LENGTH = 100;
const DEFAULT_TEMPLATE_ID: ChannelTemplatePresetId = 'standard';
const UNAVAILABLE_MESSAGE =
  'サーバーと通信できませんでした。時間をおいてもう一度お試しください。';
const NOT_LINKED_CHOICE_NAME =
  'Discord アカウントが未連携です（アプリに Discord でログインしてください）';
const NOT_LINKED_CHOICE_VALUE = 'not-linked';
const NOT_LINKED_MESSAGE =
  'シナプレ管理くんに Discord でログインしてから実行してください（アカウントが連携されていません）。';

const stringOption = (
  options: APIApplicationCommandInteractionDataOption[] | undefined,
  name: string,
): string | null => {
  const option = options?.find((o) => o.name === name);
  return option?.type === ApplicationCommandOptionType.String
    ? option.value
    : null;
};

/** 実行者の Discord ユーザー ID（サーバー内ならメンバー、それ以外はユーザー） */
const invokerIdOf = (
  interaction:
    | APIApplicationCommandAutocompleteInteraction
    | APIChatInputApplicationCommandInteraction,
): string | null => interaction.member?.user.id ?? interaction.user?.id ?? null;

type Choice = { name: string; value: string };

const toChoices = (choices: Choice[]): APIInteractionResponse => ({
  type: InteractionResponseType.ApplicationCommandAutocompleteResult,
  data: {
    choices: choices.map(({ name, value }) => ({
      name: truncate(name, CHOICE_NAME_MAX_LENGTH),
      value,
    })),
  },
});

/** セッションの候補: 実行者が GM・作成者で、まだ終わっていないもの */
const findSessionChoices = async (
  env: DiscordBotEnv,
  discordUserId: string,
  query: string,
): Promise<Choice[]> => {
  const appUserId = await fetchAppUserIdByDiscordId(env, discordUserId);
  if (!appUserId.success) return [];
  // 未連携だと候補が出ない理由が分からないため、案内を候補として出す（選ぶと未連携の案内を返す）
  if (isNil(appUserId.data)) {
    return [{ name: NOT_LINKED_CHOICE_NAME, value: NOT_LINKED_CHOICE_VALUE }];
  }
  const sessions = await fetchManagedSessions(env, appUserId.data, query);
  if (!sessions.success) {
    logger.warn`セッション候補の取得に失敗: ${sessions.error}`;
    return [];
  }
  return sessions.data.map((s) => ({
    name: s.session_name,
    value: s.game_session_id,
  }));
};

/** テンプレートの候補: 既定のものと、実行者が作ったもの */
const findTemplateChoices = async (
  env: DiscordBotEnv,
  discordUserId: string,
  query: string,
): Promise<Choice[]> => {
  const own = await fetchOwnTemplates(env, discordUserId);
  if (!own.success) {
    logger.warn`テンプレート候補の取得に失敗: ${own.error}`;
  }
  const keyword = query.toLowerCase();
  return [
    ...Object.entries(CHANNEL_TEMPLATE_PRESETS).map(
      ([value, { name, summary }]) => ({
        name: `${name}（${summary}）`,
        value,
      }),
    ),
    ...(own.success ? own.data : []).map((template) => ({
      name: template.name,
      value: template.template_id,
    })),
  ].filter(({ name }) => name.toLowerCase().includes(keyword));
};

/** /channels で入力中の欄の候補を返す */
export const handleChannelsAutocomplete = async (
  interaction: APIApplicationCommandAutocompleteInteraction,
  env: DiscordBotEnv,
): Promise<APIInteractionResponse> => {
  const discordUserId = invokerIdOf(interaction);
  if (isNil(discordUserId)) return toChoices([]);
  const { options } = interaction.data;
  const isTemplateFocused = options.some(
    (option) =>
      option.name === CHANNELS_OPTION_TEMPLATE &&
      'focused' in option &&
      option.focused,
  );
  return toChoices(
    isTemplateFocused
      ? await findTemplateChoices(
          env,
          discordUserId,
          stringOption(options, CHANNELS_OPTION_TEMPLATE) ?? '',
        )
      : await findSessionChoices(
          env,
          discordUserId,
          stringOption(options, CHANNELS_OPTION_SESSION) ?? '',
        ),
  );
};

/** 作成結果を利用者向けの文面にする */
const formatCreated = (created: CreatedSessionChannels): string =>
  [
    `チャンネルを作成しました: ${created.channelUrl}`,
    `PC 別チャンネル: ${created.playerChannelCount}個`,
    ...(created.skippedMemberCount > 0
      ? [
          `権限を付けられなかった参加者: ${created.skippedMemberCount}人（Discord 未連携かこのサーバーに未参加）`,
        ]
      : []),
    '参加確定・日程確定は10分ごとに自動で反映されます。セッションの終了・中止から7日後にチャンネルは削除されます。',
  ].join('\n');

type CreateRequest = {
  sessionId: string;
  guildId: string;
  templateId: CreateSessionChannelsInput['templateId'];
  discordUserId: string;
};

/** 作成して、返信する文面を作る */
const createForReply = async (
  env: DiscordBotEnv,
  input: CreateRequest,
): Promise<string> => {
  const appUserId = await fetchAppUserIdByDiscordId(env, input.discordUserId);
  if (!appUserId.success) return UNAVAILABLE_MESSAGE;
  if (isNil(appUserId.data)) return NOT_LINKED_MESSAGE;
  const created = await createSessionChannels(env, {
    sessionId: input.sessionId,
    guildId: input.guildId,
    templateId: input.templateId,
    appUserId: appUserId.data,
  });
  return created.success ? formatCreated(created.data) : created.error.message;
};

/** 作成して、遅延応答を結果で置き換える。例外でも「考え中…」のまま残さない */
const createAndReply = async (
  env: DiscordBotEnv,
  interactionToken: string,
  input: CreateRequest,
): Promise<void> => {
  let message = UNAVAILABLE_MESSAGE;
  try {
    message = await createForReply(env, input);
  } catch (e) {
    logger.error`チャンネル作成で例外: ${e}`;
  }
  const edited = await editOriginalResponse(env, interactionToken, message);
  if (!edited.success) {
    logger.error`チャンネル作成結果の返信に失敗: ${edited.error}`;
  }
};

/**
 * /channels: セッション用のカテゴリとチャンネルを作成する。
 * 作成は Discord の応答期限（3秒）を超えうるため、先に遅延応答を返して裏で作成する
 */
export const handleChannelsCommand = (
  interaction: APIChatInputApplicationCommandInteraction,
  env: DiscordBotEnv,
): APIInteractionResponse => {
  const guildId = interaction.guild_id;
  const discordUserId = invokerIdOf(interaction);
  if (isNil(guildId) || isNil(discordUserId)) {
    return ephemeral('このコマンドはサーバー内で実行してください。');
  }
  const sessionId = stringOption(
    interaction.data.options,
    CHANNELS_OPTION_SESSION,
  );
  if (isNil(sessionId)) return ephemeral('セッションを指定してください。');
  const templateOption = stringOption(
    interaction.data.options,
    CHANNELS_OPTION_TEMPLATE,
  );
  const templateId = templateIdSchema.safeParse(
    templateOption ?? DEFAULT_TEMPLATE_ID,
  );
  if (!templateId.success) {
    return ephemeral('テンプレートを選び直してください。');
  }

  // 応答を返した後も作成を続けられるよう、Workers に完了まで待たせる
  waitUntil(
    createAndReply(env, interaction.token, {
      sessionId,
      guildId,
      templateId: templateId.data,
      discordUserId,
    }),
  );
  return {
    type: InteractionResponseType.DeferredChannelMessageWithSource,
    data: { flags: MessageFlags.Ephemeral },
  };
};
