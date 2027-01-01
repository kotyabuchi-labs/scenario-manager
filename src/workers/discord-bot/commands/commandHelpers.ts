import {
  type APIApplicationCommandInteractionDataOption,
  type APIButtonComponent,
  type APIInteraction,
  type APIInteractionResponse,
  type APIMessageTopLevelComponent,
  ApplicationCommandOptionType,
  ButtonStyle,
  ComponentType,
  InteractionResponseType,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { editOriginalResponse } from '../discordApi';
import { toJstShortDate, truncate } from '../notifications/format';
import { fetchAppUserIdByDiscordId } from './channelsRepository';

import { parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';

import type { Result } from '@/types/result';
import type { DiscordBotEnv } from '../env';
import type { SessionChoiceRow } from './channelsRepository';

const logger = getAppLogger(['app', 'discord-bot']);
/** オートコンプリートの候補名の上限（Discord の仕様） */
export const CHOICE_NAME_MAX_LENGTH = 100;
const NOT_LINKED_TEXT = 'シナプレ管理くんのアカウントと連携していません';
const NOT_LINKED_CHOICE_VALUE = 'not-linked';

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
    return [
      {
        name: `${NOT_LINKED_TEXT}（実行すると案内が出ます）`,
        value: NOT_LINKED_CHOICE_VALUE,
      },
    ];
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

/** セッション名に続ける日程。同じ名前のセッションを取り違えないように付ける */
export const scheduleSuffix = (scheduleDate: string | null) =>
  isNil(scheduleDate)
    ? '（日程未定）'
    : `（${toJstShortDate(parseTimestamp(scheduleDate), new Date())}）`;

export type Reply = {
  content: string;
  components?: APIMessageTopLevelComponent[];
};

export const buttonRow = (
  ...components: APIButtonComponent[]
): APIMessageTopLevelComponent => ({
  type: ComponentType.ActionRow,
  components,
});

/** Discord を連携していない人への返信。連携はアプリ設定でする */
export const notLinkedReply = (env: DiscordBotEnv): Reply => ({
  content: `${NOT_LINKED_TEXT}。`,
  components: [
    buttonRow({
      type: ComponentType.Button,
      style: ButtonStyle.Link,
      label: 'アプリ設定を開く',
      url: `${env.APP_BASE_URL}/settings#discord`,
    }),
  ],
});

/** 返信を書き換える。できなくても、利用者には前の返信が残る */
export const editReply = async (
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
    logger.error`コマンドの返信の書き換えに失敗: ${edited.error}`;
  }
};

/** ボタンを押した返信を書き換える。渡さなければ、ボタンは消える */
export const updateReply = ({
  content,
  components = [],
}: Reply): APIInteractionResponse => ({
  type: InteractionResponseType.UpdateMessage,
  data: { content, components },
});
