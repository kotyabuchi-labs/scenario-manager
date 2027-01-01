import {
  type APIApplicationCommandAutocompleteInteraction,
  type APIChatInputApplicationCommandInteraction,
  type APIInteractionResponse,
  type APIMessageComponentInteraction,
  ButtonStyle,
  ComponentType,
  InteractionResponseType,
  MessageFlags,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { createSessionChannelsInputSchema } from '../channels/schema';
import {
  createChannelsIfEveryoneCanJoin,
  createSessionChannels,
} from '../channels/service';
import { escapeMarkdown, truncate } from '../notifications/format';
import { ephemeral } from '../responses';
import {
  fetchAppUserIdByDiscordId,
  fetchManagedSessions,
  fetchOwnTemplates,
} from './channelsRepository';
import {
  buttonRow,
  type Choice,
  editReply,
  findSessionChoices,
  GUILD_ONLY_MESSAGE,
  invokerIdOf,
  NOT_LINKED_MESSAGE,
  type Reply,
  SESSION_REQUIRED_MESSAGE,
  scheduleSuffix,
  stringOption,
  toChoices,
  updateReply,
} from './commandHelpers';
import {
  CHANNELS_COMMAND_NAME,
  CHANNELS_OPTION_SESSION,
  CHANNELS_OPTION_TEMPLATE,
} from './definitions';

import { waitUntil } from 'cloudflare:workers';
import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';
import { getAppLogger } from '@/lib/logger';

import type {
  ChannelCreation,
  CreatedSessionChannels,
  CreateSessionChannelsInput,
  PendingMembers,
} from '../channels/types';
import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/** 作成を始める前に止まったとき */
const NOT_CREATED_MESSAGE =
  'サーバーと通信できませんでした。チャンネルは作成されていません。';
const CREATION_FAILED_MESSAGE = 'チャンネルを作成できませんでした。';
const CREATING_MESSAGE = 'チャンネルを作成しています。';
const CANCELLED_MESSAGE = 'チャンネルを作成しませんでした。';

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

/** 本文の上限（2000字）に収まるように抑える、1行に並べる名前の数と長さ */
const MAX_LISTED_NAMES = 10;
const LISTED_NAME_MAX_LENGTH = 20;

const listNames = (names: string[]): string => {
  const restCount = names.length - MAX_LISTED_NAMES;
  const listed = names
    .slice(0, MAX_LISTED_NAMES)
    .map((name) => escapeMarkdown(truncate(name, LISTED_NAME_MAX_LENGTH)))
    .join('、');
  return restCount > 0 ? `${listed}、ほか${restCount}人` : listed;
};

const pendingLines = ({
  notInGuild,
  notLinked,
  unchecked,
}: PendingMembers): string[] =>
  Object.entries({
    サーバー未参加: notInGuild,
    Discord未連携: notLinked,
    このあと確認: unchecked,
  }).flatMap(([label, names]) =>
    names.length > 0 ? [`${label}: ${listNames(names)}`] : [],
  );

/** 作成結果を利用者向けの文面にする */
const formatCreated = (created: CreatedSessionChannels): string => {
  const pending = pendingLines(created.pendingMembers);
  const hasPending = pending.length > 0;
  return [
    `チャンネルを作成しました: ${created.channelUrl}`,
    `テンプレート: ${created.templateName}`,
    `PC 別チャンネル: ${created.playerChannelCount}個`,
    ...(hasPending ? ['', '**まだ入れない人**', ...pending, ''] : []),
    `${hasPending ? '参加確定・日程確定・サーバー参加・Discord連携' : '参加確定・日程確定'}は10分ごとに自動で反映されます。セッションの終了・中止から7日後にチャンネルは削除されます。`,
  ].join('\n');
};

type CreateRequest = {
  sessionId: string;
  guildId: string;
  templateId: CreateSessionChannelsInput['templateId'];
  discordUserId: string;
};

const CANCEL_BUTTON_ID = `${CHANNELS_COMMAND_NAME}:cancel`;
const PROCEED_BUTTON_PREFIX = `${CHANNELS_COMMAND_NAME}:proceed`;

/** 作るかどうかの確認。入れない人がいなければ、作るかどうかだけを聞く */
const confirmationOf = (
  {
    sessionName,
    scheduleDate,
    pendingMembers,
  }: Extract<ChannelCreation, { status: 'UNCONFIRMED' }>,
  { sessionId, templateId }: CreateRequest,
): Reply => {
  const session = `「${escapeMarkdown(sessionName)}」${scheduleSuffix(scheduleDate)}のチャンネル`;
  const count =
    pendingMembers.notInGuild.length + pendingMembers.notLinked.length;
  return {
    content:
      count > 0
        ? [
            `**${session}に、まだ入れない人が${count}人います。このまま作成しますか？**`,
            ...pendingLines({ ...pendingMembers, unchecked: [] }),
            '',
            'あとから参加・連携した人も、自動で入れるようになります。',
          ].join('\n')
        : `**${session}を作成しますか？**`,
    components: [
      buttonRow(
        {
          type: ComponentType.Button,
          style: ButtonStyle.Secondary,
          label: 'キャンセル',
          custom_id: CANCEL_BUTTON_ID,
        },
        {
          type: ComponentType.Button,
          style: ButtonStyle.Primary,
          label: 'このまま作成',
          custom_id: `${PROCEED_BUTTON_PREFIX}:${sessionId}:${templateId ?? ''}`,
        },
      ),
    ],
  };
};

/** 作成して、返信を作る。確認していなければ、全員が入れるときだけ作る */
const createForReply = async (
  env: DiscordBotEnv,
  request: CreateRequest,
  isConfirmed: boolean,
): Promise<Reply> => {
  const { discordUserId, ...target } = request;
  const appUserId = await fetchAppUserIdByDiscordId(env, discordUserId);
  if (!appUserId.success) return { content: NOT_CREATED_MESSAGE };
  if (isNil(appUserId.data)) return { content: NOT_LINKED_MESSAGE };
  const input = { ...target, appUserId: appUserId.data };
  if (isConfirmed) {
    const created = await createSessionChannels(env, input);
    return {
      content: created.success
        ? formatCreated(created.data)
        : created.error.message,
    };
  }
  const creation = await createChannelsIfEveryoneCanJoin(env, input);
  if (!creation.success) return { content: creation.error.message };
  return creation.data.status === 'CREATED'
    ? { content: formatCreated(creation.data.created) }
    : confirmationOf(creation.data, request);
};

/** 作成して、返信を結果で置き換える。例外でも「考え中…」のまま残さない */
const createAndReply = async (
  env: DiscordBotEnv,
  interactionToken: string,
  request: CreateRequest,
  isConfirmed: boolean,
): Promise<void> => {
  let reply: Reply = { content: CREATION_FAILED_MESSAGE };
  try {
    reply = await createForReply(env, request, isConfirmed);
  } catch (e) {
    logger.error`チャンネル作成で例外: ${e}`;
  }
  await editReply(env, interactionToken, reply);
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
    createAndReply(
      env,
      interaction.token,
      { sessionId, guildId, templateId: templateId.data, discordUserId },
      false,
    ),
  );
  return {
    type: InteractionResponseType.DeferredChannelMessageWithSource,
    data: { flags: MessageFlags.Ephemeral },
  };
};

/** 「このまま作成」で作る内容。値の形は作成の入口が確かめる。知らないボタンなら null */
const parseProceedButtonId = (
  customId: string,
): Pick<CreateRequest, 'sessionId' | 'templateId'> | null => {
  if (!customId.startsWith(`${PROCEED_BUTTON_PREFIX}:`)) return null;
  const [sessionId, templateOption] = customId
    .slice(PROCEED_BUTTON_PREFIX.length + 1)
    .split(':');
  if (isNil(sessionId) || isNil(templateOption)) return null;
  return {
    sessionId,
    templateId: templateOption === '' ? null : templateOption,
  };
};

/** 入れない人がいるときの確認のボタン。知らないボタンなら null */
export const handleChannelsButton = (
  interaction: APIMessageComponentInteraction,
  env: DiscordBotEnv,
): APIInteractionResponse | null => {
  const customId = interaction.data.custom_id;
  if (customId === CANCEL_BUTTON_ID) {
    return updateReply({ content: CANCELLED_MESSAGE });
  }
  const target = parseProceedButtonId(customId);
  const guildId = interaction.guild_id;
  const discordUserId = invokerIdOf(interaction);
  if (isNil(target) || isNil(guildId) || isNil(discordUserId)) return null;
  waitUntil(
    createAndReply(
      env,
      interaction.token,
      { ...target, guildId, discordUserId },
      true,
    ),
  );
  return updateReply({ content: CREATING_MESSAGE });
};
