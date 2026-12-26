import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { getConfirmedTimeBlocks } from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys, toRecord } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from './interface';

const logger = getAppLogger(['app', 'sessions']);

/**
 * セッションの申請一覧を取得する（PENDING・CONFIRMED のみ、WITHDRAWN除外）
 */
export const getApplications = async (
  sessionId: string,
): Promise<Result<ApplicationWithUser[]>> => {
  try {
    const supabase = await createDbClient();

    const [{ data, error }, { data: messages, error: messagesError }] =
      await Promise.all([
        supabase
          .from('session_participants')
          .select(
            'session_id, user_id, participant_type, participant_status, applied_at, approved_at, users(user_id, user_name, nickname, image, bio)',
          )
          .eq('session_id', sessionId)
          .neq('participant_status', 'WITHDRAWN')
          .order('applied_at', { ascending: true }),
        supabase
          .rpc(
            'get_session_participant_private_fields',
            { p_session_id: sessionId },
            { get: true },
          )
          .select('user_id, application_message'),
      ]);

    if (error) {
      logger.error`申請一覧取得エラー: ${error.message}`;
      return err(new Error(error.message));
    }
    if (!isNil(messagesError)) {
      logger.error`申請の一言メッセージ取得エラー（sessionId: ${sessionId}）: ${messagesError.message}`;
      return err(new Error('申請の一言メッセージを取得できませんでした'));
    }
    const messageByUserId = new Map(
      (messages ?? []).map((row) => [row.user_id, row.application_message]),
    );

    // Supabase の型付きデータから直接マッピング（camelCaseKeys 不要）
    const applications: ApplicationWithUser[] = (data ?? []).map((p) => {
      const userRecord = toRecord(p.users);
      const user = camelCaseKeys(userRecord) as ApplicationWithUser['user'];
      return {
        sessionId: p.session_id,
        userId: p.user_id,
        participantType: p.participant_type,
        participantStatus: p.participant_status,
        applicationMessage: messageByUserId.get(p.user_id) ?? null,
        appliedAt: p.applied_at,
        approvedAt: p.approved_at,
        user,
      };
    });

    return ok(applications);
  } catch (e) {
    logger.error`getApplications 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 参加申請管理に表示するセッションの要約と確定日程を取得する。
 */
export const getApplicationSessionSummary = async (
  sessionId: string,
): Promise<Result<ApplicationSessionSummary>> => {
  try {
    const supabase = await createDbClient();

    const [
      { data, error },
      { data: scheduleTimeBlocks, error: scheduleTimeBlocksError },
    ] = await Promise.all([
      supabase
        .from('game_sessions')
        .select(
          'session_name, session_phase, schedule_phase, schedule_date, max_participant_count, remaining_seat_count, keeper:users!game_sessions_keeper_id_users_user_id_fk(user_id, user_name, nickname)',
        )
        .eq('game_session_id', sessionId)
        .maybeSingle(),
      supabase
        .from('game_schedule_time_blocks')
        .select('start_at, end_at')
        .eq('session_id', sessionId)
        .order('block_order', { ascending: true }),
    ]);

    if (error) {
      logger.error`セッション要約取得エラー: ${error.message}`;
      return err(new Error(error.message));
    }
    if (scheduleTimeBlocksError) {
      logger.error`確定日程取得エラー: ${scheduleTimeBlocksError.message}`;
      return err(new Error(scheduleTimeBlocksError.message));
    }

    if (isNil(data)) {
      return err(new Error('セッションが見つかりません'));
    }

    return ok({
      sessionName: data.session_name,
      sessionPhase: data.session_phase,
      scheduleDate: data.schedule_date,
      maxParticipantCount: data.max_participant_count,
      remainingSeatCount: data.remaining_seat_count,
      keeper: isNil(data.keeper)
        ? null
        : {
            userId: data.keeper.user_id,
            userName: data.keeper.user_name,
            nickname: data.keeper.nickname,
          },
      scheduleTimeBlocks: getConfirmedTimeBlocks(
        data.schedule_phase,
        scheduleTimeBlocks ?? [],
      ).map((block) => ({
        startAt: block.start_at,
        endAt: block.end_at,
      })),
    });
  } catch (e) {
    logger.error`getApplicationSessionSummary 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
