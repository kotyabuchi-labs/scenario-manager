import { ButtonStyle, ComponentType } from 'discord-api-types/v10';
import { isNil } from 'ramda';

import { NAME_MAX_LENGTH, NO_MENTIONS } from './constants';
import { escapeMarkdown, toJstDisplayRange, truncate } from './format';
import { reminderPathOf } from './reminderPath';

import { parseTimestamp } from '@/lib/dateTime';

import type {
  APIEmbedField,
  RESTPostAPIChannelMessageJSONBody,
} from 'discord-api-types/v10';
import type { Reminder, SessionRow } from './types';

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

/** リマインダーの DM */
export const reminderDmMessage = (
  reminder: Reminder,
  appBaseUrl: string,
): RESTPostAPIChannelMessageJSONBody => {
  const { session } = reminder;
  const base = { session, appBaseUrl };
  const url = `${appBaseUrl}${reminderPathOf(reminder)}`;
  switch (reminder.kind) {
    case 'SESSION_DAY_BEFORE':
    case 'SESSION_HOUR_BEFORE': {
      const startAt = parseTimestamp(reminder.block.start_at);
      const endAt = parseTimestamp(reminder.block.end_at);
      // Discord が、開いた時点から見た「3時間後」のような表示に置き換える
      const remaining = `<t:${Math.floor(startAt.getTime() / 1000)}:R>`;
      return sessionMessage({
        ...base,
        ...(reminder.kind === 'SESSION_HOUR_BEFORE'
          ? {
              headline: { before: 'まもなく', after: 'が始まります。' },
              color: EMBED_COLORS.hourBefore,
            }
          : {
              headline: { after: 'の開始が近づいています。' },
              color: EMBED_COLORS.dayBefore,
            }),
        mainField: {
          name: '日時',
          value: `${toJstDisplayRange(startAt, endAt)} ${remaining}`,
        },
        button: { label: 'セッションを見る', url },
      });
    }
    case 'SCHEDULE_NOT_SUBMITTED':
      return sessionMessage({
        ...base,
        headline: { after: 'のスケジュールがまだ提出されていません。' },
        color: EMBED_COLORS.schedule,
        mainField: {
          name: '提出状況',
          value: `${reminder.totalCount}人中${reminder.submittedCount}人が提出済み`,
        },
        button: { label: 'スケジュールを提出', url },
      });
    case 'DATE_NOT_CONFIRMED':
      return sessionMessage({
        ...base,
        headline: { after: 'の全員のスケジュールが揃いました。' },
        color: EMBED_COLORS.schedule,
        mainField: {
          name: '提出状況',
          value: `${reminder.memberCount}人全員が提出済み`,
        },
        button: { label: '日程を確定', url },
      });
    default: {
      const unhandled: never = reminder;
      return unhandled;
    }
  }
};
