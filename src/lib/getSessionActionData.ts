import { ParticipantStatuses, SchedulePhases, SessionPhases } from '@/db/enum';
import { err, ok } from '@/types/result';

import type { createDbClient } from '@/lib/supabase/server';

/**
 * 対象のセッション
 * - todo: ホームの「あなたの番」。提出の確認は日程調整中のセッションに限る
 * - page: 一覧の1ページ分。渡した ID だけを見る
 */
type SessionActionTarget =
  | { kind: 'todo' }
  | { kind: 'page'; sessionIds: string[] };

/** 主催卓の未処理申請と本人の提出済みセッションを一括取得する。 */
export const getSessionActionData = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  userId: string,
  target: SessionActionTarget,
) => {
  const submittedSessionIds = new Set<string>();
  if (target.kind === 'page' && target.sessionIds.length === 0) {
    return ok({ pendingApplications: [], submittedSessionIds });
  }

  let applicationsQuery = supabase
    .from('game_sessions')
    .select(
      'game_session_id, session_name, created_by_id, keeper_id, pending_applications:session_participants!inner(user_id)',
    )
    .or(`created_by_id.eq.${userId},keeper_id.eq.${userId}`)
    .neq('session_phase', SessionPhases.COMPLETED.value)
    .neq('session_phase', SessionPhases.CANCELLED.value)
    .eq(
      'pending_applications.participant_status',
      ParticipantStatuses.PENDING.value,
    )
    .order('game_session_id', { ascending: false });
  let submissionsQuery = supabase
    .from('game_sessions')
    .select(
      'game_session_id, submission:session_availability_time_blocks!inner(user_id)',
    )
    .neq('session_phase', SessionPhases.COMPLETED.value)
    .neq('session_phase', SessionPhases.CANCELLED.value)
    .eq('submission.user_id', userId)
    .limit(1, { referencedTable: 'submission' });

  if (target.kind === 'todo') {
    submissionsQuery = submissionsQuery.eq(
      'schedule_phase',
      SchedulePhases.ADJUSTING.value,
    );
  } else {
    applicationsQuery = applicationsQuery.in(
      'game_session_id',
      target.sessionIds,
    );
    submissionsQuery = submissionsQuery.in(
      'game_session_id',
      target.sessionIds,
    );
  }

  const [applications, submissions] = await Promise.all([
    applicationsQuery,
    submissionsQuery,
  ]);
  if (applications.error) return err(new Error(applications.error.message));
  if (submissions.error) return err(new Error(submissions.error.message));

  for (const session of submissions.data) {
    submittedSessionIds.add(session.game_session_id);
  }
  const pendingApplications = applications.data.map((session) => ({
    gameSessionId: session.game_session_id,
    sessionName: session.session_name,
    pendingCount: session.pending_applications.length,
    isHost: session.created_by_id === userId,
    isKeeper: session.keeper_id === userId,
  }));
  return ok({ pendingApplications, submittedSessionIds });
};
