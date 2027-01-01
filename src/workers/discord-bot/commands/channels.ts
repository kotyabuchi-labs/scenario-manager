import {
  type APIApplicationCommandAutocompleteInteraction,
  type APIChatInputApplicationCommandInteraction,
  type APIInteractionResponse,
  InteractionResponseType,
  MessageFlags,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { createSessionChannelsInputSchema } from '../channels/schema';
import { createSessionChannels } from '../channels/service';
import { editOriginalResponse } from '../discordApi';
import { ephemeral } from '../responses';
import {
  fetchAppUserIdByDiscordId,
  fetchManagedSessions,
  fetchOwnTemplates,
} from './channelsRepository';
import {
  type Choice,
  findSessionChoices,
  GUILD_ONLY_MESSAGE,
  invokerIdOf,
  NOT_LINKED_MESSAGE,
  SESSION_REQUIRED_MESSAGE,
  stringOption,
  toChoices,
} from './commandHelpers';
import {
  CHANNELS_OPTION_SESSION,
  CHANNELS_OPTION_TEMPLATE,
} from './definitions';

import { waitUntil } from 'cloudflare:workers';
import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';
import { getAppLogger } from '@/lib/logger';

import type {
  CreatedSessionChannels,
  CreateSessionChannelsInput,
} from '../channels/types';
import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/** 作成を始める前に止まったとき */
const NOT_CREATED_MESSAGE =
  'サーバーと通信できませんでした。チャンネルは作成されていません。';
const CREATION_FAILED_MESSAGE = 'チャンネルを作成できませんでした。';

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
      : await findSessionChoices(env, discordUserId, (appUserId) =>
          fetchManagedSessions(
            env,
            appUserId,
            stringOption(options, CHANNELS_OPTION_SESSION) ?? '',
          ),
        ),
  );
};

/** 作成結果を利用者向けの文面にする */
const formatCreated = (created: CreatedSessionChannels): string =>
  [
    `チャンネルを作成しました: ${created.channelUrl}`,
    `テンプレート: ${created.templateName}`,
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
  if (!appUserId.success) return NOT_CREATED_MESSAGE;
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
  let message = CREATION_FAILED_MESSAGE;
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
    return ephemeral(GUILD_ONLY_MESSAGE);
  }
  const sessionId = stringOption(
    interaction.data.options,
    CHANNELS_OPTION_SESSION,
  );
  if (isNil(sessionId)) return ephemeral(SESSION_REQUIRED_MESSAGE);
  const templateOption = stringOption(
    interaction.data.options,
    CHANNELS_OPTION_TEMPLATE,
  );
  const templateId =
    createSessionChannelsInputSchema.shape.templateId.safeParse(templateOption);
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
