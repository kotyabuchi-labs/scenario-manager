import { isNil } from 'ramda';

import { parseTimestamp } from './dateTime';

import { ParticipantStatuses, SchedulePhases, SessionPhases } from '@/db/enum';
import { err, ok } from '@/types/result';

import type { createDbClient } from '@/lib/supabase/server';

/**
 * 対象のセッション
 * - todo: ホームの「返事・提出待ち」。提出の確認は日程調整中のセッションに限る
 * - page: 一覧の1ページ分。渡した ID だけを見る
 */
type SessionActionTarget =
  | { kind: 'todo' }
  | { kind: 'page'; sessionIds: string[] };

/** 主催卓の未処理申請と本人の提出済みセッションを一括取得する。提出済みの見方は Discord の催促（notifications/plan.ts）とそろえる。 */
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
    .contains('manager_ids', [userId])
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
      'game_session_id, rescheduled_at, submission:session_availability_time_blocks!inner(end_at)',
    )
    .neq('session_phase', SessionPhases.COMPLETED.value)
    .neq('session_phase', SessionPhases.CANCELLED.value)
    .eq('submission.user_id', userId)
    .order('end_at', { referencedTable: 'submission', ascending: false })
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

  const now = Date.now();
  for (const session of submissions.data) {
    // 再調整中は、前に提出した時間帯がすべて過ぎていれば、出し直しが要るので未提出と同じに扱う
    const hasUsableSubmission =
      isNil(session.rescheduled_at) ||
      session.submission.some(
        ({ end_at }) => parseTimestamp(end_at).getTime() > now,
      );
    if (hasUsableSubmission) submittedSessionIds.add(session.game_session_id);
  }
  const pendingApplications = applications.data.map((session) => ({
    gameSessionId: session.game_session_id,
    sessionName: session.session_name,
    pendingCount: session.pending_applications.length,
    isHost: session.created_by_id === userId,
    // 作成者でない主催者は、2人目以降も GM。作成者が2人目以降の GM のときは主催の印だけにする
    isKeeper: session.keeper_id === userId || session.created_by_id !== userId,
  }));
  return ok({ pendingApplications, submittedSessionIds });
};
