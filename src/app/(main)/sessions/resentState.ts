import { isNil, whereEq } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';

import type { Tables } from '@/db/types';

const logger = getAppLogger(['app', 'sessions']);

/**
 * 応答が届かずに送り直された操作が断られたときに、前に送ったものが済んでいて、
 * セッションがもう目的の状態になっているかを調べる。調べられなければ false
 */
export const isSessionInState = async (
  sessionId: string,
  expected: Partial<
    Pick<
      Tables<'game_sessions'>,
      | 'session_phase'
      | 'schedule_phase'
      | 'session_name'
      | 'session_description'
      | 'max_participant_count'
      | 'is_beginner_friendly'
      | 'visibility'
      | 'scenario_id'
    >
  >,
): Promise<boolean> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('game_sessions')
    .select(
      'session_phase, schedule_phase, session_name, session_description, max_participant_count, is_beginner_friendly, visibility, scenario_id',
    )
    .eq('game_session_id', sessionId)
    .maybeSingle();
  if (!isNil(error)) {
    logger.error`送り直しのあとのセッションの取得エラー: ${error.message}`;
    return false;
  }
  return !isNil(data) && whereEq(expected, data);
};

type Participation = Pick<
  Tables<'session_participants'>,
  'participant_type' | 'participant_status'
>;

/** isSessionInState と同じことを、1人の参加の状態で調べる。行が無ければ null を渡す */
export const isParticipationInState = async (
  sessionId: string,
  userId: string,
  isDone: (participation: Participation | null) => boolean,
): Promise<boolean> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('session_participants')
    .select('participant_type, participant_status')
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!isNil(error)) {
    logger.error`送り直しのあとの参加の取得エラー: ${error.message}`;
    return false;
  }
  return isDone(data);
};
