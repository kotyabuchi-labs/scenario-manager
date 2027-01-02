import type { Tables } from '@/db/types';
import type { CamelCaseKeys } from '@/lib/supabase/transform';

/** ユーザー情報付きの参加申請。 */
type ApplicationWithUser = CamelCaseKeys<
  Pick<
    Tables<'session_participants'>,
    | 'session_id'
    | 'user_id'
    | 'participant_type'
    | 'participant_status'
    | 'application_message'
    | 'applied_at'
    | 'approved_at'
  >
> & {
  /** 退会した人は null */
  user: CamelCaseKeys<
    Pick<
      Tables<'users'>,
      'user_id' | 'user_name' | 'nickname' | 'image' | 'bio'
    >
  > | null;
};

type ApplicationSessionSummary = CamelCaseKeys<
  Pick<
    Tables<'game_sessions'>,
    | 'session_name'
    | 'session_phase'
    | 'schedule_date'
    | 'max_participant_count'
    | 'remaining_seat_count'
  >
> & {
  /** 今の GM。GM の枠の申請を承認すると入れ替わる */
  keeper: CamelCaseKeys<
    Pick<Tables<'users'>, 'user_id' | 'user_name' | 'nickname'>
  > | null;
  scheduleTimeBlocks: CamelCaseKeys<
    Pick<Tables<'game_schedule_time_blocks'>, 'start_at' | 'end_at'>
  >[];
};

export type { ApplicationSessionSummary, ApplicationWithUser };
