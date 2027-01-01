import type { RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';
import type { Database } from '@/db/types';

type Tables = Database['public']['Tables'];

type OptOutKind = Database['public']['Enums']['notification_opt_out_kind'];

/** 本人が受け取るかを選べる DM の種類 */
type DmKind = Extract<
  OptOutKind,
  | 'SESSION_DAY_BEFORE'
  | 'SESSION_HOUR_BEFORE'
  | 'SCHEDULE_NOT_SUBMITTED'
  | 'DATE_NOT_CONFIRMED'
>;

type GuildRow = Pick<
  Tables['discord_guilds']['Row'],
  'guild_id' | 'notify_channel_id' | 'created_at'
>;
type ScenarioRow = Pick<
  Tables['scenarios']['Row'],
  'scenario_id' | 'name' | 'author' | 'description' | 'created_at'
>;
type SessionRow = Pick<
  Tables['game_sessions']['Row'],
  | 'game_session_id'
  | 'session_name'
  | 'session_phase'
  | 'schedule_phase'
  | 'manager_ids'
  | 'rescheduled_at'
> & {
  scenario: Pick<Tables['scenarios']['Row'], 'name'> | null;
  /** GM。決まっていなければ null */
  keeper: Pick<Tables['users']['Row'], 'nickname'> | null;
};
type ScheduleBlockRow = Pick<
  Tables['game_schedule_time_blocks']['Row'],
  'game_schedule_time_block_id' | 'session_id' | 'start_at' | 'end_at'
>;
type ParticipantRow = Pick<
  Tables['session_participants']['Row'],
  'session_id' | 'user_id' | 'participant_status' | 'participant_type'
>;
type AvailabilityRow = Pick<
  Tables['session_availability_time_blocks']['Row'],
  'session_id' | 'user_id' | 'end_at'
>;
type UserRow = Pick<
  Tables['users']['Row'],
  'user_id' | 'discord_account_id' | 'discord_dm_enabled'
> & {
  /** 本人が Discord の DM で受け取らないと決めた種類 */
  notification_opt_outs: { kind: OptOutKind }[];
};

/** 1人に送るリマインダー1件。Discord の DM とプッシュ通知の両方が、ここから文を作る */
type Reminder = {
  /** 二重送信防止用の一意キー */
  key: string;
  userId: string;
  session: SessionRow;
} & (
  | {
      kind: 'SESSION_DAY_BEFORE' | 'SESSION_HOUR_BEFORE';
      block: ScheduleBlockRow;
    }
  | {
      kind: 'SCHEDULE_NOT_SUBMITTED';
      submittedCount: number;
      totalCount: number;
    }
  | { kind: 'DATE_NOT_CONFIRMED'; memberCount: number }
);

/** 通知の宛先 */
type NotificationTarget =
  | { kind: 'channel'; channelId: string }
  | { kind: 'dm'; discordUserId: string };

/** 送信する通知1件。key は二重送信防止用の一意キー */
type NotificationJob = {
  key: string;
  target: NotificationTarget;
  message: RESTPostAPIChannelMessageJSONBody;
};

export type {
  AvailabilityRow,
  DmKind,
  GuildRow,
  NotificationJob,
  NotificationTarget,
  ParticipantRow,
  Reminder,
  ScenarioRow,
  ScheduleBlockRow,
  SessionRow,
  UserRow,
};
