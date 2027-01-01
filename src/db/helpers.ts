import { isNil } from 'ramda';

import { err, ok, type Result } from '@/types/result';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { CamelCaseKeys } from '@/lib/supabase/transform';
import type { Database } from './types';

/**
 * Supabase テーブルの Row 型をキャメルケースに変換した型を取得するヘルパー
 */
type Tables = Database['public']['Tables'];

// 各テーブルのRow型（キャメルケース変換済み）
export type UserRow = CamelCaseKeys<Tables['users']['Row']>;
/** 誰でも読める利用者の列。DB の列の許可と同じ一覧にする。残りの列は本人だけが getCurrentUser で読める。 */
export type PublicUserRow = Pick<
  UserRow,
  | 'userId'
  | 'userName'
  | 'nickname'
  | 'bio'
  | 'image'
  | 'role'
  | 'favoriteScenarios'
  | 'lastloginAt'
  | 'createdAt'
  | 'updatedAt'
>;
export type ScenarioRow = CamelCaseKeys<Tables['scenarios']['Row']>;
export type ScenarioSystemRow = CamelCaseKeys<
  Tables['scenario_systems']['Row']
>;
export type TagRow = CamelCaseKeys<Tables['tags']['Row']>;
export type ScenarioTagRow = CamelCaseKeys<Tables['scenario_tags']['Row']>;
export type GameSessionRow = CamelCaseKeys<Tables['game_sessions']['Row']>;
export type GameScheduleTimeBlockRow = CamelCaseKeys<
  Tables['game_schedule_time_blocks']['Row']
>;
export type SessionParticipantRow = CamelCaseKeys<
  Tables['session_participants']['Row']
>;
export type SessionAvailabilityTimeBlockRow = CamelCaseKeys<
  Tables['session_availability_time_blocks']['Row']
>;
export type UserReviewRow = CamelCaseKeys<Tables['user_reviews']['Row']>;
export type UserScenarioPreferenceRow = CamelCaseKeys<
  Tables['user_scenario_preferences']['Row']
>;
export type VideoLinkRow = CamelCaseKeys<Tables['video_links']['Row']>;
export type FeedbackRow = CamelCaseKeys<Tables['feedbacks']['Row']>;
export type FeedbackVoteRow = CamelCaseKeys<Tables['feedback_votes']['Row']>;
export type FeedbackCommentRow = CamelCaseKeys<
  Tables['feedback_comments']['Row']
>;
export type NotificationRow = CamelCaseKeys<Tables['notifications']['Row']>;
export type SessionLinkRow = CamelCaseKeys<Tables['session_links']['Row']>;

// Insert型（キャメルケース変換済み）
export type UserInsert = CamelCaseKeys<Tables['users']['Insert']>;
export type GameSessionInsert = CamelCaseKeys<
  Tables['game_sessions']['Insert']
>;
export type SessionParticipantInsert = CamelCaseKeys<
  Tables['session_participants']['Insert']
>;
export type FeedbackInsert = CamelCaseKeys<Tables['feedbacks']['Insert']>;
export type ScenarioInsert = CamelCaseKeys<Tables['scenarios']['Insert']>;
export type ScenarioTagInsert = CamelCaseKeys<
  Tables['scenario_tags']['Insert']
>;
export type UserReviewInsert = CamelCaseKeys<Tables['user_reviews']['Insert']>;
export type UserScenarioPreferenceInsert = CamelCaseKeys<
  Tables['user_scenario_preferences']['Insert']
>;
export type GameScheduleTimeBlockInsert = CamelCaseKeys<
  Tables['game_schedule_time_blocks']['Insert']
>;
export type SessionAvailabilityTimeBlockInsert = CamelCaseKeys<
  Tables['session_availability_time_blocks']['Insert']
>;

/** PostgreSQL の一意制約違反 */
const UNIQUE_VIOLATION_CODE = '23505';
/** users.user_name の一意制約（supabase/migrations/0000） */
const USER_NAME_UNIQUE_CONSTRAINT = 'users_user_name_unique';

type DbError = { code: string; message: string };

/** 保存の失敗が、指定した名前の一意制約（主キーは「表の名前_pkey」）に反したためか。 */
export const isUniqueViolation = (error: DbError, constraint: string) =>
  error.code === UNIQUE_VIOLATION_CODE &&
  error.message.includes(`"${constraint}"`);

/** 保存の失敗が、ほかの利用者と同じユーザーIDにしたためか。 */
export const isUserNameTakenError = (error: DbError) =>
  isUniqueViolation(error, USER_NAME_UNIQUE_CONSTRAINT);

type DbClientLike = Pick<SupabaseClient<Database>, 'rpc'>;

/**
 * ログイン中の本人の行を、公開しない列も含めて問い合わせる。
 * Supabase の API の入口は、DB の API との接続が切れたとき、GET だけを取り直し、POST は 502 で返す。
 * 読み取りだけの関数なので GET で送る。
 */
export const selectCurrentUser = (supabase: DbClientLike) =>
  supabase.rpc('get_current_user', undefined, { get: true });

/** ログイン中の本人の、アプリ内部の user_id（ULID）と役割。 */
export type CurrentAppUser = Pick<UserRow, 'userId' | 'role'>;

/** ログイン中の本人の、アプリ内部の利用者を解決する。未登録なら null。 */
export const resolveCurrentAppUser = async (
  supabase: DbClientLike,
): Promise<Result<CurrentAppUser | null>> => {
  const { data, error } = await selectCurrentUser(supabase)
    .select('user_id, role')
    .maybeSingle();

  if (!isNil(error)) return err(new Error(error.message));
  return ok(isNil(data) ? null : { userId: data.user_id, role: data.role });
};
