import { isNil } from 'ramda';

import { DAY_MS, EMBED_TITLE_MAX_LENGTH, HOUR_MS } from './constants';
import { toJstDateKey, toJstDisplay, toJstHour, truncate } from './format';

import { parseTimestamp } from '@/lib/dateTime';

import type { RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';
import type {
  AvailabilityRow,
  DmKind,
  GuildRow,
  NotificationJob,
  ParticipantRow,
  ScenarioRow,
  ScheduleBlockRow,
  SessionRow,
  UserRow,
} from './types';

/** リマインドを送る日本時間の時刻（夜にまとめて1日1回） */
export const REMINDER_HOUR_JST = 20;

/** リマインドを送る時間帯（日本時間20時台）か */
export const isReminderTime = (now: Date): boolean =>
  toJstHour(now) === REMINDER_HOUR_JST;

/** 新着通知の説明文の最大長（Embed description の上限 4096 より十分短く） */
const DESCRIPTION_MAX_LENGTH = 200;
/** 終了・中止したセッションには通知しない */
const INACTIVE_SESSION_PHASES: ReadonlyArray<SessionRow['session_phase']> = [
  'COMPLETED',
  'CANCELLED',
];
/** 日程を決めるときに、スケジュールが揃うのを待つ人（観戦者は除く） */
const MEMBER_TYPES: ReadonlyArray<ParticipantRow['participant_type']> = [
  'KEEPER',
  'PLAYER',
];

/** メンションで誰かを呼び出さないよう、すべて無効にする */
const NO_MENTIONS: Pick<RESTPostAPIChannelMessageJSONBody, 'allowed_mentions'> =
  { allowed_mentions: { parse: [] } };

const textMessage = (content: string): RESTPostAPIChannelMessageJSONBody => ({
  content,
  ...NO_MENTIONS,
});

/** URL を <> で囲み、Discord のリンクプレビュー展開を抑止する */
const linkLine = (url: string) => `<${url}>`;

const isActiveSession = (session: SessionRow) =>
  !INACTIVE_SESSION_PHASES.includes(session.session_phase);

/** 確定した参加者を、観戦者も含めて返す */
const confirmedParticipants = (
  participants: ParticipantRow[],
  sessionId: string,
) =>
  participants.filter(
    (p) => p.session_id === sessionId && p.participant_status === 'CONFIRMED',
  );

const isMember = ({ participant_type }: ParticipantRow) =>
  MEMBER_TYPES.includes(participant_type);

/**
 * DM の宛先。DM 通知に同意していて（設定がオンで）、その種類を受け取らないと決めていない人だけを返す。
 * Discord 連携やサーバーの /setup だけでは同意扱いにしない
 */
const dmRecipientOf = (
  users: UserRow[],
  userId: string,
  dmKind: DmKind,
): string | null => {
  const user = users.find((u) => u.user_id === userId);
  if (isNil(user) || !user.discord_dm_enabled) return null;
  if (user.notification_opt_outs.some(({ kind }) => kind === dmKind))
    return null;
  return user.discord_account_id;
};

/**
 * 新着シナリオを、通知先を設定済みの各サーバーへ投稿する。
 * サーバーの設定より前に登録されたシナリオは流さない（初回設定時の大量投稿を防ぐ）。
 */
export const planNewScenarioNotifications = ({
  scenarios,
  guilds,
  appBaseUrl,
}: {
  scenarios: ScenarioRow[];
  guilds: GuildRow[];
  appBaseUrl: string;
}): NotificationJob[] =>
  guilds.flatMap((guild) => {
    const channelId = guild.notify_channel_id;
    if (isNil(channelId)) return [];
    return scenarios
      .filter(
        (s) => parseTimestamp(s.created_at) >= parseTimestamp(guild.created_at),
      )
      .map((scenario) => ({
        key: `scenario_new:${scenario.scenario_id}:${guild.guild_id}`,
        target: { kind: 'channel', channelId },
        message: {
          content: '新しいシナリオが登録されました。',
          embeds: [
            {
              title: truncate(scenario.name, EMBED_TITLE_MAX_LENGTH),
              url: `${appBaseUrl}/scenarios/${scenario.scenario_id}`,
              ...(isNil(scenario.author)
                ? {}
                : {
                    author: {
                      name: truncate(scenario.author, EMBED_TITLE_MAX_LENGTH),
                    },
                  }),
              ...(isNil(scenario.description)
                ? {}
                : {
                    description: truncate(
                      scenario.description,
                      DESCRIPTION_MAX_LENGTH,
                    ),
                  }),
            },
          ],
          ...NO_MENTIONS,
        },
      }));
  });

/**
 * 確定した日程の開始が近いことを、確定した参加者（観戦者を含む）へ DM で知らせる。
 * 開始1時間以内なら「まもなく」、24時間以内なら「前日」の通知を1回ずつ送る。
 */
export const planUpcomingSessionNotifications = ({
  now,
  blocks,
  sessions,
  participants,
  users,
  appBaseUrl,
}: {
  now: Date;
  blocks: ScheduleBlockRow[];
  sessions: SessionRow[];
  participants: ParticipantRow[];
  users: UserRow[];
  appBaseUrl: string;
}): NotificationJob[] =>
  blocks.flatMap((block) => {
    const session = sessions.find(
      (s) => s.game_session_id === block.session_id,
    );
    if (
      isNil(session) ||
      session.schedule_phase !== 'CONFIRMED' ||
      !isActiveSession(session)
    )
      return [];
    const startAt = parseTimestamp(block.start_at);
    const remaining = startAt.getTime() - now.getTime();
    if (remaining <= 0 || remaining > DAY_MS) return [];
    const kind = remaining <= HOUR_MS ? 'hour' : 'day';
    const headline =
      kind === 'hour'
        ? `まもなくセッション「${session.session_name}」が始まります。`
        : `セッション「${session.session_name}」の開始が近づいています。`;
    const content = [
      headline,
      `開始: ${toJstDisplay(startAt)}`,
      linkLine(`${appBaseUrl}/sessions/${session.game_session_id}`),
    ].join('\n');

    return confirmedParticipants(participants, session.game_session_id).flatMap(
      (member) => {
        const discordUserId = dmRecipientOf(
          users,
          member.user_id,
          kind === 'hour' ? 'SESSION_HOUR_BEFORE' : 'SESSION_DAY_BEFORE',
        );
        if (isNil(discordUserId)) return [];
        return [
          {
            key: `session_upcoming:${block.game_schedule_time_block_id}:${kind}:${member.user_id}`,
            target: { kind: 'dm', discordUserId },
            message: textMessage(content),
          },
        ];
      },
    );
  });

/**
 * 日程調整中のセッションについて、1日1回（20時台）リマインドする。
 * - スケジュール未提出の確定した参加者（観戦者を含む） → 提出のリマインド
 * - 観戦者を除く全員が提出済み → GM と作成者に日程確定のリマインド。観戦者は待たない
 * 再調整では前に提出したスケジュールが残るので、これからの時間帯を出している人だけを提出済みと数える。
 */
export const planScheduleReminders = ({
  now,
  sessions,
  participants,
  availabilities,
  users,
  appBaseUrl,
}: {
  now: Date;
  sessions: SessionRow[];
  participants: ParticipantRow[];
  availabilities: AvailabilityRow[];
  users: UserRow[];
  appBaseUrl: string;
}): NotificationJob[] => {
  if (!isReminderTime(now)) return [];
  const dateKey = toJstDateKey(now);

  return sessions.flatMap((session) => {
    if (session.schedule_phase !== 'ADJUSTING' || !isActiveSession(session))
      return [];
    const sessionId = session.game_session_id;
    const confirmed = confirmedParticipants(participants, sessionId);
    const submitted = new Set(
      availabilities
        .filter(
          (a) =>
            a.session_id === sessionId &&
            (isNil(session.rescheduled_at) || parseTimestamp(a.end_at) > now),
        )
        .map((a) => a.user_id),
    );
    const missing = confirmed.filter((p) => !submitted.has(p.user_id));

    const submitContent = [
      `セッション「${session.session_name}」のスケジュールがまだ提出されていません。`,
      'スケジュール調整に参加してください。',
      linkLine(`${appBaseUrl}/sessions/${sessionId}/schedule/availability`),
    ].join('\n');
    const submitReminders = missing.flatMap(
      ({ user_id }): NotificationJob[] => {
        const discordUserId = dmRecipientOf(
          users,
          user_id,
          'SCHEDULE_NOT_SUBMITTED',
        );
        if (isNil(discordUserId)) return [];
        return [
          {
            key: `availability_reminder:${sessionId}:${user_id}:${dateKey}`,
            target: { kind: 'dm', discordUserId },
            message: textMessage(submitContent),
          },
        ];
      },
    );
    if (!confirmed.some(isMember) || missing.some(isMember))
      return submitReminders;

    const confirmContent = [
      `セッション「${session.session_name}」は全員のスケジュールが揃いました。`,
      '日程を確定してください。',
      linkLine(`${appBaseUrl}/sessions/${sessionId}/schedule/confirm`),
    ].join('\n');
    const confirmReminders = session.manager_ids.flatMap(
      (managerId): NotificationJob[] => {
        const discordUserId = dmRecipientOf(
          users,
          managerId,
          'DATE_NOT_CONFIRMED',
        );
        if (isNil(discordUserId)) return [];
        return [
          {
            key: `confirm_reminder:${sessionId}:${managerId}:${dateKey}`,
            target: { kind: 'dm', discordUserId },
            message: textMessage(confirmContent),
          },
        ];
      },
    );
    return [...submitReminders, ...confirmReminders];
  });
};
