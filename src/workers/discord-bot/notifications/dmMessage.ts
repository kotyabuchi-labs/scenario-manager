import { ButtonStyle, ComponentType } from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { NAME_MAX_LENGTH, NO_MENTIONS } from './constants';
import { escapeMarkdown, toJstDisplayRange, truncate } from './format';

import { parseTimestamp } from '@/lib/dateTime';

import type {
  APIEmbedField,
  RESTPostAPIChannelMessageJSONBody,
} from 'discord-api-types/v10';
import type { ScheduleBlockRow, SessionRow } from './types';

/** 枠の左端の線の色。用件は本文でも伝える */
const EMBED_COLORS = {
  dayBefore: 0x5fa877,
  hourBefore: 0xd9944a,
  schedule: 0x5b93cf,
} as const;

/** 利用者が付けた名前を、DM に載せる形にする */
const toDisplayName = (name: string) =>
  escapeMarkdown(truncate(name, NAME_MAX_LENGTH));

const sessionUrlOf = (appBaseUrl: string, session: SessionRow) =>
  `${appBaseUrl}/sessions/${session.game_session_id}`;

/** DM の共通の形。本文1行、セッションの枠、次にすることのリンクのボタン */
const sessionMessage = ({
  session,
  appBaseUrl,
  headline,
  color,
  mainField,
  button,
}: {
  session: SessionRow;
  appBaseUrl: string;
  /** スマホの通知にも出る1行。セッション名の前と後ろの言葉 */
  headline: { before?: string; after: string };
  color: number;
  /** 用件ごとに違う、いちばん上の項目 */
  mainField: APIEmbedField;
  button: { label: string; url: string };
}): RESTPostAPIChannelMessageJSONBody => {
  const sessionName = toDisplayName(session.session_name);
  return {
    content: `${headline.before ?? ''}「${sessionName}」${headline.after}`,
    embeds: [
      {
        title: sessionName,
        url: sessionUrlOf(appBaseUrl, session),
        color,
        fields: [
          mainField,
          ...(isNil(session.scenario)
            ? []
            : [
                {
                  name: 'シナリオ',
                  value: toDisplayName(session.scenario.name),
                  inline: true,
                },
              ]),
          {
            name: 'GM',
            value: isNil(session.keeper)
              ? '未定'
              : toDisplayName(session.keeper.nickname),
            inline: true,
          },
        ],
      },
    ],
    components: [
      {
        type: ComponentType.ActionRow,
        components: [
          { type: ComponentType.Button, style: ButtonStyle.Link, ...button },
        ],
      },
    ],
    ...NO_MENTIONS,
  };
};

/** 開始が近いことを知らせる DM（前日と1時間前） */
export const startNoticeMessage = ({
  kind,
  session,
  block,
  appBaseUrl,
}: {
  kind: 'day' | 'hour';
  session: SessionRow;
  block: ScheduleBlockRow;
  appBaseUrl: string;
}) => {
  const startAt = parseTimestamp(block.start_at);
  // Discord が、開いた時点から見た「3時間後」のような表示に置き換える
  const remaining = `<t:${Math.floor(startAt.getTime() / 1000)}:R>`;
  return sessionMessage({
    session,
    appBaseUrl,
    headline:
      kind === 'hour'
        ? { before: 'まもなく', after: 'が始まります。' }
        : { after: 'の開始が近づいています。' },
    color: kind === 'hour' ? EMBED_COLORS.hourBefore : EMBED_COLORS.dayBefore,
    mainField: {
      name: '日時',
      value: `${toJstDisplayRange(startAt, parseTimestamp(block.end_at))} ${remaining}`,
    },
    button: {
      label: 'セッションを見る',
      url: sessionUrlOf(appBaseUrl, session),
    },
  });
};

/** スケジュールの提出を促す DM */
export const submitReminderMessage = ({
  session,
  submittedCount,
  totalCount,
  appBaseUrl,
}: {
  session: SessionRow;
  submittedCount: number;
  totalCount: number;
  appBaseUrl: string;
}) =>
  sessionMessage({
    session,
    appBaseUrl,
    headline: { after: 'のスケジュールがまだ提出されていません。' },
    color: EMBED_COLORS.schedule,
    mainField: {
      name: '提出状況',
      value: `${totalCount}人中${submittedCount}人が提出済み`,
    },
    button: {
      label: 'スケジュールを提出',
      url: `${sessionUrlOf(appBaseUrl, session)}/schedule/availability`,
    },
  });

/** スケジュールが揃い、日程を確定できることを知らせる DM */
export const confirmReminderMessage = ({
  session,
  memberCount,
  appBaseUrl,
}: {
  session: SessionRow;
  memberCount: number;
  appBaseUrl: string;
}) =>
  sessionMessage({
    session,
    appBaseUrl,
    headline: { after: 'の全員のスケジュールが揃いました。' },
    color: EMBED_COLORS.schedule,
    mainField: { name: '提出状況', value: `${memberCount}人全員が提出済み` },
    button: {
      label: '日程を確定',
      url: `${sessionUrlOf(appBaseUrl, session)}/schedule/confirm`,
    },
  });
