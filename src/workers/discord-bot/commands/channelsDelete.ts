import {
  type APIApplicationCommandAutocompleteInteraction,
  type APIChatInputApplicationCommandInteraction,
  type APIInteractionResponse,
  type APIMessageComponentInteraction,
  type APIMessageTopLevelComponent,
  ButtonStyle,
  ComponentType,
  InteractionResponseType,
  MessageFlags,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { CLOSED_PHASES } from '../channels/constants';
import {
  type RequestedDeletionOutcome,
  startRequestedDeletion,
} from '../channels/requestedDeletion';
import { parseChannelIds } from '../channels/schema';
import { editOriginalResponse } from '../discordApi';
import { ephemeral } from '../responses';
import {
  type DeletionRequestOutcome,
  type DeletionTargetRow,
  fetchAppUserIdByDiscordId,
  fetchDeletionTarget,
  fetchSessionsWithChannels,
  requestChannelDeletion,
} from './channelsRepository';
import {
  findSessionChoices,
  GUILD_ONLY_MESSAGE,
  invokerIdOf,
  NOT_LINKED_MESSAGE,
  SESSION_REQUIRED_MESSAGE,
  stringOption,
  toChoices,
  UNAVAILABLE_MESSAGE,
} from './commandHelpers';
import {
  CHANNELS_DELETE_COMMAND_NAME,
  CHANNELS_DELETE_OPTION_SESSION,
} from './definitions';

import { waitUntil } from 'cloudflare:workers';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

const DELETING_MESSAGE = 'チャンネルを削除しています。';
const CANCELLED_MESSAGE = 'チャンネルを削除しませんでした。';
const NOT_MANAGER_MESSAGE =
  'チャンネルを削除できるのはセッションの主催者だけです。';
const NOT_CREATED_MESSAGE =
  'このサーバーに、このセッションのチャンネルはありません。';
const REFUSAL_MESSAGES: Record<
  Exclude<DeletionRequestOutcome, 'REQUESTED'>,
  string
> = {
  NOT_MANAGER: NOT_MANAGER_MESSAGE,
  NOT_CREATED: NOT_CREATED_MESSAGE,
  RECREATED:
    'チャンネルが作り直されています。もう一度 /channels-delete を実行してください。',
};

const CANCEL_BUTTON_ID = `${CHANNELS_DELETE_COMMAND_NAME}:cancel`;
const CONFIRM_BUTTON_PREFIX = `${CHANNELS_DELETE_COMMAND_NAME}:confirm`;

/** 確認した内容。押すまでに作り直されていたら消さないように、カテゴリも持つ */
type ConfirmedTarget = { sessionId: string; categoryId: string };

const toConfirmButtonId = ({ sessionId, categoryId }: ConfirmedTarget) =>
  `${CONFIRM_BUTTON_PREFIX}:${sessionId}:${categoryId}`;

const parseConfirmButtonId = (customId: string): ConfirmedTarget | null => {
  if (!customId.startsWith(`${CONFIRM_BUTTON_PREFIX}:`)) return null;
  const [sessionId, categoryId] = customId
    .slice(CONFIRM_BUTTON_PREFIX.length + 1)
    .split(':');
  return isNil(sessionId) || isNil(categoryId)
    ? null
    : { sessionId, categoryId };
};

/** /channels-delete で入力中のセッションの候補を返す */
export const handleChannelsDeleteAutocomplete = async (
  interaction: APIApplicationCommandAutocompleteInteraction,
  env: DiscordBotEnv,
): Promise<APIInteractionResponse> => {
  const guildId = interaction.guild_id;
  const discordUserId = invokerIdOf(interaction);
  if (isNil(guildId) || isNil(discordUserId)) return toChoices([]);
  const query =
    stringOption(interaction.data.options, CHANNELS_DELETE_OPTION_SESSION) ??
    '';
  return toChoices(
    await findSessionChoices(env, discordUserId, (appUserId) =>
      fetchSessionsWithChannels(env, appUserId, guildId, query),
    ),
  );
};

type Reply = { content: string; components?: APIMessageTopLevelComponent[] };

const confirmationOf = (
  sessionName: string,
  channelCount: number,
  target: ConfirmedTarget,
): Reply => ({
  content: `「${sessionName}」のために作った${channelCount > 0 ? `${channelCount}個のチャンネル` : 'カテゴリ'}を削除します。\n参加者の書き込みや画像もすべて消え、取り消せません。`,
  components: [
    {
      type: ComponentType.ActionRow,
      components: [
        {
          type: ComponentType.Button,
          style: ButtonStyle.Secondary,
          label: 'キャンセル',
          custom_id: CANCEL_BUTTON_ID,
        },
        {
          type: ComponentType.Button,
          style: ButtonStyle.Danger,
          label: '削除する',
          custom_id: toConfirmButtonId(target),
        },
      ],
    },
  ],
});

type DeleteCommand = {
  sessionId: string;
  guildId: string;
  discordUserId: string;
};

/** 実行した人のアプリの利用者 ID と、消すセッションを読む。読めなければ、返す文言をエラーにする */
const loadTarget = async (
  env: DiscordBotEnv,
  sessionId: string,
  discordUserId: string,
): Promise<
  Result<{ appUserId: string; session: DeletionTargetRow }, string>
> => {
  const [appUserId, session] = await Promise.all([
    fetchAppUserIdByDiscordId(env, discordUserId),
    fetchDeletionTarget(env, sessionId),
  ]);
  for (const loaded of [appUserId, session]) {
    if (loaded.success) continue;
    logger.error`チャンネルを削除するセッションの取得に失敗: ${sessionId} ${loaded.error}`;
  }
  if (!appUserId.success || !session.success) return err(UNAVAILABLE_MESSAGE);
  if (isNil(appUserId.data)) return err(NOT_LINKED_MESSAGE);
  if (isNil(session.data)) return err(NOT_CREATED_MESSAGE);
  return ok({ appUserId: appUserId.data, session: session.data });
};

/** 削除できるかを確かめて、確認か、できない理由を作る。ここでは何も消さない */
const prepareConfirmation = async (
  env: DiscordBotEnv,
  { sessionId, guildId, discordUserId }: DeleteCommand,
): Promise<Reply> => {
  const target = await loadTarget(env, sessionId, discordUserId);
  if (!target.success) return { content: target.error };
  const { appUserId, session } = target.data;
  const { manager_ids, session_name, session_discord_channels } = session;
  if (!manager_ids.includes(appUserId)) {
    return { content: NOT_MANAGER_MESSAGE };
  }
  if (
    isNil(session_discord_channels) ||
    !session_discord_channels.is_ready ||
    session_discord_channels.guild_id !== guildId ||
    isNil(session_discord_channels.category_id)
  ) {
    return { content: NOT_CREATED_MESSAGE };
  }
  if (!isNil(session_discord_channels.deletion_requested_at)) {
    return { content: DELETING_MESSAGE };
  }
  const channelIds = parseChannelIds(session_discord_channels.channels);
  if (isNil(channelIds)) {
    logger.error`チャンネル記録の形が不正です: ${sessionId}`;
    return { content: UNAVAILABLE_MESSAGE };
  }
  return confirmationOf(session_name, channelIds.length, {
    sessionId,
    categoryId: session_discord_channels.category_id,
  });
};

/** 返信を書き換える。できなくても、利用者には前の返信が残る */
const editReply = async (
  env: DiscordBotEnv,
  interactionToken: string,
  { content, components }: Reply,
): Promise<void> => {
  const edited = await editOriginalResponse(
    env,
    interactionToken,
    content,
    components,
  );
  if (!edited.success) {
    logger.error`チャンネルの削除の返信に失敗: ${edited.error}`;
  }
};

/** 確認を返信する。例外でも「考え中…」のまま残さない */
const replyConfirmation = async (
  env: DiscordBotEnv,
  interactionToken: string,
  command: DeleteCommand,
): Promise<void> => {
  let reply: Reply = { content: UNAVAILABLE_MESSAGE };
  try {
    reply = await prepareConfirmation(env, command);
  } catch (e) {
    logger.error`チャンネルの削除の確認で例外: ${e}`;
  }
  await editReply(env, interactionToken, reply);
};

/** /channels-delete: 消えるものを示して、ボタンで確認する。DB の遅れに備えて、先に遅延応答を返す */
export const handleChannelsDeleteCommand = (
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
    CHANNELS_DELETE_OPTION_SESSION,
  );
  if (isNil(sessionId)) return ephemeral(SESSION_REQUIRED_MESSAGE);
  waitUntil(
    replyConfirmation(env, interaction.token, {
      sessionId,
      guildId,
      discordUserId,
    }),
  );
  return {
    type: InteractionResponseType.DeferredChannelMessageWithSource,
    data: { flags: MessageFlags.Ephemeral },
  };
};

/** 1回で終わったか、あきらめたときの返信。続きが残っていれば、「削除しています」のままにする */
const resultMessageOf = (
  outcome: RequestedDeletionOutcome,
  isClosed: boolean,
): string | null => {
  if (outcome.status === 'deleted') {
    // 終了・中止したセッションには作れない
    return isClosed
      ? 'チャンネルを削除しました。'
      : 'チャンネルを削除しました。/channels を実行すると作り直せます。';
  }
  if (outcome.status === 'unreadable') return UNAVAILABLE_MESSAGE;
  if (outcome.status !== 'stopped') return null;
  const remaining =
    outcome.remainingCount > 0
      ? `${outcome.remainingCount}個のチャンネル`
      : 'カテゴリ';
  return `${remaining}を削除できませんでした。Bot の権限を確かめてください。`;
};

/** 頼めるかを確かめ直して削除を頼み、すぐに消し始める。書き換える返信が無ければ null */
const deleteConfirmed = async (
  env: DiscordBotEnv,
  { sessionId, categoryId }: ConfirmedTarget,
  discordUserId: string,
): Promise<string | null> => {
  const target = await loadTarget(env, sessionId, discordUserId);
  if (!target.success) return target.error;
  const { appUserId, session } = target.data;
  const requested = await requestChannelDeletion(env, {
    sessionId,
    categoryId,
    appUserId,
  });
  if (!requested.success) {
    logger.error`チャンネルの削除の依頼に失敗: ${sessionId} ${requested.error}`;
    return UNAVAILABLE_MESSAGE;
  }
  if (requested.data !== 'REQUESTED') return REFUSAL_MESSAGES[requested.data];
  // 先に頼まれた削除が動いているので、重ねて始めない
  if (!isNil(session.session_discord_channels?.deletion_requested_at)) {
    return null;
  }
  return resultMessageOf(
    await startRequestedDeletion(env, sessionId),
    CLOSED_PHASES.includes(session.session_phase),
  );
};

const deleteAndReply = async (
  env: DiscordBotEnv,
  interactionToken: string,
  target: ConfirmedTarget,
  discordUserId: string,
): Promise<void> => {
  try {
    const content = await deleteConfirmed(env, target, discordUserId);
    if (!isNil(content)) await editReply(env, interactionToken, { content });
  } catch (e) {
    // 依頼を記録したあとなら、1分ごとの処理が続ける
    logger.error`コマンドからのチャンネルの削除で例外: ${target.sessionId} ${e}`;
  }
};

/** 確認の返信を書き換えて、ボタンを消す */
const updateConfirmation = (content: string): APIInteractionResponse => ({
  type: InteractionResponseType.UpdateMessage,
  data: { content, components: [] },
});

/** 確認のボタン。「削除する」を押して初めて消す。知らないボタンなら null */
export const handleChannelsDeleteButton = (
  interaction: APIMessageComponentInteraction,
  env: DiscordBotEnv,
): APIInteractionResponse | null => {
  const customId = interaction.data.custom_id;
  if (customId === CANCEL_BUTTON_ID) {
    return updateConfirmation(CANCELLED_MESSAGE);
  }
  const target = parseConfirmButtonId(customId);
  const discordUserId = invokerIdOf(interaction);
  if (isNil(target) || isNil(discordUserId)) return null;
  waitUntil(deleteAndReply(env, interaction.token, target, discordUserId));
  return updateConfirmation(DELETING_MESSAGE);
};
