import {
  type APIApplicationCommandInteractionDataOption,
  type APIInteraction,
  type APIInteractionResponse,
  ApplicationCommandOptionType,
  InteractionResponseType,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { truncate } from '../notifications/format';
import { fetchAppUserIdByDiscordId } from './channelsRepository';

import { getAppLogger } from '@/lib/logger';

import type { Result } from '@/types/result';
import type { DiscordBotEnv } from '../env';
import type { SessionChoiceRow } from './channelsRepository';

const logger = getAppLogger(['app', 'discord-bot']);
/** オートコンプリートの候補名の上限（Discord の仕様） */
export const CHOICE_NAME_MAX_LENGTH = 100;
const NOT_LINKED_CHOICE_NAME =
  'Discord アカウントが未連携です（アプリに Discord でログインしてください）';
const NOT_LINKED_CHOICE_VALUE = 'not-linked';

export const NOT_LINKED_MESSAGE =
  'シナプレ管理くんに Discord でログインしてから実行してください（アカウントが連携されていません）。';
export const GUILD_ONLY_MESSAGE =
  'このコマンドはサーバー内で実行してください。';
export const SESSION_REQUIRED_MESSAGE = 'セッションを指定してください。';

export const stringOption = (
  options: APIApplicationCommandInteractionDataOption[] | undefined,
  name: string,
): string | null => {
  const option = options?.find((o) => o.name === name);
  return option?.type === ApplicationCommandOptionType.String
    ? option.value
    : null;
};

/** 実行者の Discord ユーザー ID（サーバー内ならメンバー、それ以外はユーザー） */
export const invokerIdOf = (
  interaction: Pick<APIInteraction, 'member' | 'user'>,
): string | null => interaction.member?.user.id ?? interaction.user?.id ?? null;

export type Choice = { name: string; value: string };

export const toChoices = (choices: Choice[]): APIInteractionResponse => ({
  type: InteractionResponseType.ApplicationCommandAutocompleteResult,
  data: {
    choices: choices.map(({ name, value }) => ({
      name: truncate(name, CHOICE_NAME_MAX_LENGTH),
      value,
    })),
  },
});

/** 実行者のセッションの候補。どのセッションを出すかは fetchSessions が、見せる名前は toName が決める */
export const findSessionChoices = async <Session extends SessionChoiceRow>(
  env: DiscordBotEnv,
  discordUserId: string,
  fetchSessions: (appUserId: string) => Promise<Result<Session[]>>,
  toName: (session: Session) => string = ({ session_name }) => session_name,
): Promise<Choice[]> => {
  const appUserId = await fetchAppUserIdByDiscordId(env, discordUserId);
  if (!appUserId.success) return [];
  // 未連携だと候補が出ない理由が分からないため、案内を候補として出す（選ぶと未連携の案内を返す）
  if (isNil(appUserId.data)) {
    return [{ name: NOT_LINKED_CHOICE_NAME, value: NOT_LINKED_CHOICE_VALUE }];
  }
  const sessions = await fetchSessions(appUserId.data);
  if (!sessions.success) {
    logger.warn`セッション候補の取得に失敗: ${sessions.error}`;
    return [];
  }
  return sessions.data.map((s) => ({
    name: toName(s),
    value: s.game_session_id,
  }));
};
