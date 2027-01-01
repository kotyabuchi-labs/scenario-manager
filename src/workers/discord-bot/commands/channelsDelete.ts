import {
  type APIApplicationCommandAutocompleteInteraction,
  type APIButtonComponent,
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
import {
  escapeMarkdown,
  toJstShortDate,
  truncate,
} from '../notifications/format';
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
  CHOICE_NAME_MAX_LENGTH,
  findSessionChoices,
  GUILD_ONLY_MESSAGE,
  invokerIdOf,
  NOT_LINKED_MESSAGE,
  SESSION_REQUIRED_MESSAGE,
  stringOption,
  toChoices,
} from './commandHelpers';
import {
  CHANNELS_DELETE_COMMAND_NAME,
  CHANNELS_DELETE_OPTION_SESSION,
} from './definitions';

import { waitUntil } from 'cloudflare:workers';
import {
  CHANNEL_PERMISSION_GUIDE,
  channelDeletionTarget,
} from '@/lib/channelDeletionTarget';
import { parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

const logger = getAppLogger(['app', 'discord-bot']);

/** 一部を消したあとでも正しいように、始まっていないことだけを書く */
const NOT_STARTED_MESSAGE =
  'サーバーと通信できませんでした。チャンネルの削除は始まっていません。';
const UNKNOWN_OUTCOME_MESSAGE =
  'サーバーと通信できず、削除できたか確認できませんでした。';
/** 記録の形が読めず、直せることが無いとき */
const NOT_DELETED_MESSAGE = 'チャンネルを削除できませんでした。';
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
/** 残ったチャンネルの確認を出すボタン。押しただけでは消えない */
const REMAINING_BUTTON_PREFIX = `${CHANNELS_DELETE_COMMAND_NAME}:remaining`;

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

/** セッション名に続ける日程。同じ名前のセッションを取り違えないように付ける */
const scheduleSuffix = (scheduleDate: string | null) =>
  isNil(scheduleDate)
    ? '（日程未定）'
    : `（${toJstShortDate(parseTimestamp(scheduleDate), new Date())}）`;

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
    await findSessionChoices(
      env,
      discordUserId,
      (appUserId) => fetchSessionsWithChannels(env, appUserId, guildId, query),
      ({ session_name, schedule_date }) => {
        const schedule = scheduleSuffix(schedule_date);
        // 長い名前でも日程は切らない
        return `${truncate(session_name, CHOICE_NAME_MAX_LENGTH - schedule.length)}${schedule}`;
      },
    ),
  );
};

type Reply = { content: string; components?: APIMessageTopLevelComponent[] };

const buttonRow = (
  ...components: APIButtonComponent[]
): APIMessageTopLevelComponent => ({
  type: ComponentType.ActionRow,
  components,
});

/** 削除中の返信。書き換わらずに残っても、続きをセッション詳細で見られるようにする */
const deletingReply = (env: DiscordBotEnv, sessionId: string): Reply => ({
  content: DELETING_MESSAGE,
  components: [
    buttonRow({
      type: ComponentType.Button,
      style: ButtonStyle.Link,
      label: 'セッション詳細を開く',
      url: `${env.APP_BASE_URL}/sessions/${sessionId}`,
    }),
  ],
});

const confirmationOf = (
  { session_name, schedule_date }: DeletionTargetRow,
  channelCount: number,
  target: ConfirmedTarget,
): Reply => ({
  content: [
    `**「${escapeMarkdown(session_name)}」${scheduleSuffix(schedule_date)}の${channelDeletionTarget(channelCount)}を削除しますか？**`,
    channelCount > 0
      ? '参加者の書き込みや画像もすべて消え、取り消せません。'
      : 'この操作は取り消せません。',
  ].join('\n'),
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
        style: ButtonStyle.Danger,
        label: '削除する',
        custom_id: toConfirmButtonId(target),
      },
    ),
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
  if (!appUserId.success || !session.success) return err(NOT_STARTED_MESSAGE);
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
  const { manager_ids, session_discord_channels } = session;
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
    return deletingReply(env, sessionId);
  }
  const channelIds = parseChannelIds(session_discord_channels.channels);
  if (isNil(channelIds)) {
    logger.error`チャンネル記録の形が不正です: ${sessionId}`;
    return { content: NOT_DELETED_MESSAGE };
  }
  return confirmationOf(session, channelIds.length, {
    sessionId,
    categoryId: session_discord_channels.category_id,
  });
};

/** 返信を書き換える。できなくても、利用者には前の返信が残る */
const editReply = async (
  env: DiscordBotEnv,
  interactionToken: string,
  // 渡さないと、前の返信のボタンが残る
  { content, components = [] }: Reply,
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
  let reply: Reply = { content: NOT_STARTED_MESSAGE };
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
const resultReplyOf = (
  sessionId: string,
  outcome: RequestedDeletionOutcome,
  isClosed: boolean,
): Reply | null => {
  if (outcome.status === 'deleted') {
    // 終了・中止したセッションには作れない
    return {
      content: isClosed
        ? 'チャンネルを削除しました。'
        : 'チャンネルを削除しました。/channels を実行すると作り直せます。',
    };
  }
  if (outcome.status === 'unreadable') return { content: NOT_DELETED_MESSAGE };
  if (outcome.status !== 'stopped') return null;
  return {
    content: `${channelDeletionTarget(outcome.remainingCount)}を削除できませんでした。${CHANNEL_PERMISSION_GUIDE}`,
    components: [
      buttonRow({
        type: ComponentType.Button,
        style: ButtonStyle.Secondary,
        label: '残りを削除',
        custom_id: `${REMAINING_BUTTON_PREFIX}:${sessionId}`,
      }),
    ],
  };
};

/**
 * 確認した削除を頼む。返事が届かなければ、頼めたか分からないので1回だけ頼み直す
 * （重ねて頼んでも結果は変わらず、作り直されたチャンネルは DB の関数が断る）
 */
const requestConfirmedDeletion = async (
  env: DiscordBotEnv,
  request: ConfirmedTarget & { appUserId: string },
) => {
  const requested = await requestChannelDeletion(env, request);
  if (requested.success) return requested;
  logger.warn`チャンネルの削除を頼み直します: ${request.sessionId} ${requested.error}`;
  return requestChannelDeletion(env, request);
};

/** 頼めるかを確かめ直して削除を頼み、すぐに消し始める。書き換える返信が無ければ null */
const deleteConfirmed = async (
  env: DiscordBotEnv,
  { sessionId, categoryId }: ConfirmedTarget,
  discordUserId: string,
): Promise<Reply | null> => {
  const target = await loadTarget(env, sessionId, discordUserId);
  if (!target.success) return { content: target.error };
  const { appUserId, session } = target.data;
  const requested = await requestConfirmedDeletion(env, {
    sessionId,
    categoryId,
    appUserId,
  });
  if (!requested.success) {
    logger.error`チャンネルの削除の依頼に失敗: ${sessionId} ${requested.error}`;
    return { content: UNKNOWN_OUTCOME_MESSAGE };
  }
  if (requested.data !== 'REQUESTED') {
    return { content: REFUSAL_MESSAGES[requested.data] };
  }
  // 先に頼まれた削除が動いているので、重ねて始めない
  if (!isNil(session.session_discord_channels?.deletion_requested_at)) {
    return null;
  }
  return resultReplyOf(
    sessionId,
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
    const reply = await deleteConfirmed(env, target, discordUserId);
    if (!isNil(reply)) await editReply(env, interactionToken, reply);
  } catch (e) {
    // 依頼を記録したあとなら、1分ごとの処理が続ける
    logger.error`コマンドからのチャンネルの削除で例外: ${target.sessionId} ${e}`;
  }
};

/** 確認の返信を書き換えて、確認のボタンを消す */
const updateConfirmation = ({
  content,
  components = [],
}: Reply): APIInteractionResponse => ({
  type: InteractionResponseType.UpdateMessage,
  data: { content, components },
});

/** 確認と、残ったときのボタン。確認の「削除する」を押して初めて消す。知らないボタンなら null */
export const handleChannelsDeleteButton = (
  interaction: APIMessageComponentInteraction,
  env: DiscordBotEnv,
): APIInteractionResponse | null => {
  const customId = interaction.data.custom_id;
  if (customId === CANCEL_BUTTON_ID) {
    return updateConfirmation({ content: CANCELLED_MESSAGE });
  }
  const discordUserId = invokerIdOf(interaction);
  if (isNil(discordUserId)) return null;
  const guildId = interaction.guild_id;
  if (customId.startsWith(`${REMAINING_BUTTON_PREFIX}:`) && !isNil(guildId)) {
    const sessionId = customId.slice(REMAINING_BUTTON_PREFIX.length + 1);
    waitUntil(
      replyConfirmation(env, interaction.token, {
        sessionId,
        guildId,
        discordUserId,
      }),
    );
    return { type: InteractionResponseType.DeferredMessageUpdate };
  }
  const target = parseConfirmButtonId(customId);
  if (isNil(target)) return null;
  waitUntil(deleteAndReply(env, interaction.token, target, discordUserId));
  return updateConfirmation(deletingReply(env, target.sessionId));
};
