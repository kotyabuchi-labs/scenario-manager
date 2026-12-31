import { isNil } from 'ramda';

import { fromEpochMs } from '@/lib/dateTime';
import { err, ok, type Result } from '@/types/result';

import type {
  APIMessageTopLevelComponent,
  RESTPostAPIChannelMessageJSONBody,
  RESTPostAPIGuildChannelJSONBody,
  RESTPutAPIChannelPermissionJSONBody,
} from 'discord-api-types/v10';
import type { DiscordBotEnv } from './env';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
/** Cron の実行時間を食い潰さないよう Discord API 呼び出しも打ち切る */
const DISCORD_TIMEOUT_MS = 5000;
const RATE_LIMITED_STATUS = 429;
const NOT_FOUND_STATUS = 404;
const FORBIDDEN_STATUS = 403;

/** Discord の JSON エラー code: 存在しないチャンネル */
const UNKNOWN_CHANNEL_CODE = 10003;

/** エラー本文から Discord の code を取り出す（JSON でなければ null） */
const parseErrorCode = (body: string): number | null => {
  try {
    const parsed: unknown = JSON.parse(body);
    return typeof parsed === 'object' &&
      !isNil(parsed) &&
      'code' in parsed &&
      typeof parsed.code === 'number'
      ? parsed.code
      : null;
  } catch {
    return null;
  }
};

/** Discord API のエラー（HTTP ステータスと Discord のエラー code を保持） */
export class DiscordApiError extends Error {
  readonly status: number;
  readonly code: number | null;

  constructor(status: number, body: string) {
    super(`Discord API ${status}: ${body}`);
    this.name = 'DiscordApiError';
    this.status = status;
    this.code = parseErrorCode(body);
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Discord API を呼ぶ（応答の形の検証は呼び出し側で行う） */
export const requestJson = async (
  env: DiscordBotEnv,
  method: HttpMethod,
  path: string,
  body?: unknown,
): Promise<Result<unknown>> => {
  try {
    const response = await fetch(`${DISCORD_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      ...(isNil(body) ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
    });
    const text = await response.text();
    if (!response.ok) return err(new DiscordApiError(response.status, text));
    // 204 No Content（削除など）は本文が空
    const parsed: unknown = text === '' ? null : JSON.parse(text);
    return ok(parsed);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('Discord API 呼び出しで例外'),
    );
  }
};

const postJson = (env: DiscordBotEnv, path: string, body: unknown) =>
  requestJson(env, 'POST', path, body);

/** GET で取得する（形の検証は呼び出し側で行う） */
export const getJson = (env: DiscordBotEnv, path: string) =>
  requestJson(env, 'GET', path);

/** API 応答からチャンネル ID を取り出す（形が想定外なら null） */
const channelIdOf = (data: unknown): string | null =>
  typeof data === 'object' &&
  !isNil(data) &&
  'id' in data &&
  typeof data.id === 'string'
    ? data.id
    : null;

/** メッセージの投稿に進む前に失敗した（届いていないと確認できる）エラー */
export class MessageNotSentError extends Error {
  constructor(cause: Error) {
    super(cause.message, { cause });
    this.name = 'MessageNotSentError';
  }
}

/**
 * Discord の応答を受け取れず（タイムアウト・通信断・想定外の応答）、
 * 操作が済んだか分からないか
 */
export const isOutcomeUnknown = (error: Error): boolean =>
  !(error instanceof DiscordApiError || error instanceof MessageNotSentError);

/**
 * 一時的な失敗と確認できたか（レート制限・Discord 側の障害・投稿に進む前の通信断）。
 * DM 拒否などの恒久的な失敗と、届いたか分からない失敗は、再送しない。
 */
export const isRetryableError = (error: Error): boolean =>
  error instanceof DiscordApiError
    ? error.status === RATE_LIMITED_STATUS || error.status >= 500
    : error instanceof MessageNotSentError;

/** レート制限に当たったか（残りの送信を打ち切る判断に使う） */
export const isRateLimited = (error: Error): boolean =>
  error instanceof DiscordApiError && error.status === RATE_LIMITED_STATUS;

/**
 * チャンネルにメッセージを投稿する
 */
export const sendChannelMessage = async (
  env: DiscordBotEnv,
  channelId: string,
  message: RESTPostAPIChannelMessageJSONBody,
): Promise<Result<void>> => {
  const result = await postJson(
    env,
    `/channels/${channelId}/messages`,
    message,
  );
  return result.success ? ok(undefined) : result;
};

/**
 * ユーザーに DM を送る（DM チャンネルを開いてから投稿する）。
 * Bot と共通のサーバーが無い・DM を拒否している場合は失敗する。
 */
export const sendDirectMessage = async (
  env: DiscordBotEnv,
  discordUserId: string,
  message: RESTPostAPIChannelMessageJSONBody,
): Promise<Result<void>> => {
  const channel = await postJson(env, '/users/@me/channels', {
    recipient_id: discordUserId,
  });
  if (!channel.success) {
    return isOutcomeUnknown(channel.error)
      ? err(new MessageNotSentError(channel.error))
      : channel;
  }
  const id = channelIdOf(channel.data);
  if (isNil(id)) {
    return err(
      new MessageNotSentError(new Error('DM チャンネルの ID を取得できません')),
    );
  }
  return sendChannelMessage(env, id, message);
};

/** 1通の DM に必要な Discord API 呼び出し回数（DM チャンネル作成 + 投稿） */
export const DM_REQUEST_COST = 2;
/** 1件のチャンネル投稿に必要な Discord API 呼び出し回数 */
export const CHANNEL_MESSAGE_REQUEST_COST = 1;

/** 権限不足か */
export const isForbidden = (error: Error): boolean =>
  error instanceof DiscordApiError && error.status === FORBIDDEN_STATUS;

/** 見つからない（削除済み・未参加）か */
export const isNotFound = (error: Error): boolean =>
  error instanceof DiscordApiError && error.status === NOT_FOUND_STATUS;

/** チャンネルが既に無い（手動で削除された等）か */
export const isUnknownChannel = (error: Error): boolean =>
  error instanceof DiscordApiError && error.code === UNKNOWN_CHANNEL_CODE;

/**
 * サーバーにチャンネル（カテゴリを含む）を作成し、作成したチャンネルの ID を返す
 */
export const createGuildChannel = async (
  env: DiscordBotEnv,
  guildId: string,
  body: RESTPostAPIGuildChannelJSONBody,
): Promise<Result<string>> => {
  const result = await postJson(env, `/guilds/${guildId}/channels`, body);
  if (!result.success) return result;
  const id = channelIdOf(result.data);
  return isNil(id)
    ? err(new Error('作成したチャンネルの ID を取得できません'))
    : ok(id);
};

/** チャンネルを削除する。既に無ければ成功扱い */
export const deleteChannel = async (
  env: DiscordBotEnv,
  channelId: string,
): Promise<Result<void>> => {
  const result = await requestJson(env, 'DELETE', `/channels/${channelId}`);
  if (result.success || isNotFound(result.error)) return ok(undefined);
  return result;
};

/** メンバー個別の権限を付ける（同じ内容で何度呼んでもよい） */
export const grantMemberPermission = async (
  env: DiscordBotEnv,
  channelId: string,
  discordUserId: string,
  overwrite: RESTPutAPIChannelPermissionJSONBody,
): Promise<Result<void>> => {
  const result = await requestJson(
    env,
    'PUT',
    `/channels/${channelId}/permissions/${discordUserId}`,
    overwrite,
  );
  return result.success ? ok(undefined) : result;
};

/** メンバー個別の権限上書きを外す。既に無ければ成功扱い */
export const revokeMemberPermission = async (
  env: DiscordBotEnv,
  channelId: string,
  discordUserId: string,
): Promise<Result<void>> => {
  const result = await requestJson(
    env,
    'DELETE',
    `/channels/${channelId}/permissions/${discordUserId}`,
  );
  if (result.success || isNotFound(result.error)) return ok(undefined);
  return result;
};

/** チャンネル（カテゴリを含む）の名前を変える */
export const renameChannel = async (
  env: DiscordBotEnv,
  channelId: string,
  name: string,
): Promise<Result<void>> => {
  const result = await requestJson(env, 'PATCH', `/channels/${channelId}`, {
    name,
  });
  return result.success ? ok(undefined) : result;
};

/** サーバーのチャンネル一覧（使う項目だけ） */
export const listGuildChannels = async (
  env: DiscordBotEnv,
  guildId: string,
): Promise<
  Result<
    {
      id: string;
      name: string;
      parentId: string | null;
      lastMessageId: string | null;
    }[]
  >
> => {
  const result = await getJson(env, `/guilds/${guildId}/channels`);
  if (!result.success) return result;
  if (!Array.isArray(result.data)) {
    return err(new Error('チャンネル一覧の形が想定外です'));
  }
  return ok(
    result.data.flatMap((item: unknown) => {
      const id = channelIdOf(item);
      if (isNil(id) || typeof item !== 'object' || isNil(item)) return [];
      const name =
        'name' in item && typeof item.name === 'string' ? item.name : '';
      const parentId =
        'parent_id' in item && typeof item.parent_id === 'string'
          ? item.parent_id
          : null;
      const lastMessageId =
        'last_message_id' in item &&
        typeof item.last_message_id === 'string' &&
        SNOWFLAKE_PATTERN.test(item.last_message_id)
          ? item.last_message_id
          : null;
      return [{ id, name, parentId, lastMessageId }];
    }),
  );
};

/**
 * ユーザーが今いるボイスチャンネルの ID。ボイスにいなければ null
 */
export const fetchUserVoiceChannelId = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserId: string,
): Promise<Result<string | null>> => {
  const result = await getJson(
    env,
    `/guilds/${guildId}/voice-states/${discordUserId}`,
  );
  // ボイスに接続していない人は 404 になる
  if (!result.success) return isNotFound(result.error) ? ok(null) : result;
  const data = result.data;
  return ok(
    typeof data === 'object' &&
      !isNil(data) &&
      'channel_id' in data &&
      typeof data.channel_id === 'string'
      ? data.channel_id
      : null,
  );
};

const DISCORD_EPOCH_MS = BigInt(1420070400000);
const SNOWFLAKE_TIMESTAMP_SHIFT = BigInt(22);
const SNOWFLAKE_PATTERN = /^\d{1,20}$/;
/** Discord の ID（Snowflake）から作成日時を取り出す（数字のみの ID を渡す） */
export const snowflakeToDate = (id: string): Date =>
  fromEpochMs(
    Number((BigInt(id) >> SNOWFLAKE_TIMESTAMP_SHIFT) + DISCORD_EPOCH_MS),
  );

/**
 * 遅延応答（「考え中…」）を、処理結果のメッセージに置き換える。
 * Interaction のトークンは15分有効
 */
export const editOriginalResponse = async (
  env: DiscordBotEnv,
  interactionToken: string,
  content: string,
  components?: APIMessageTopLevelComponent[],
): Promise<Result<void>> => {
  const result = await requestJson(
    env,
    'PATCH',
    `/webhooks/${env.DISCORD_APPLICATION_ID}/${interactionToken}/messages/@original`,
    { content, components },
  );
  return result.success ? ok(undefined) : result;
};
