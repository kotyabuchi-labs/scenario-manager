import { isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  findLastSavedAt,
  SCHEDULE_CONFLICT_CODE,
  SCHEDULE_CONFLICT_MESSAGE,
  toLastSavedAtArgument,
} from '../scheduleConflict';

import { ParticipantStatuses } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { buildScheduleRecommendations } from '@/lib/availability/recommendation';
import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';
import {
  clipToFutureTimeBlocks,
  hasNewPastTimeBlock,
  PAST_TIME_BLOCK_MESSAGE,
  sortTimeBlocksByStart,
} from '@/lib/availability/timeBlockUtils';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import {
  camelCaseKeys,
  camelCaseRows,
  toRecordArray,
} from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type {
  ConfirmedScheduleTimeBlockRow,
  RecommendationGroup,
} from '../availability/interface';
import type { ConfirmScheduleTimeBlocksValues } from './schema';

const logger = getAppLogger(['app', 'sessions', 'schedule', 'confirm']);

/**
 * 確定日程を全置換する（RPC でアトミック実行、再編集可）
 */
export const replaceConfirmedScheduleTimeBlocks = async (
  sessionId: string,
  actorUserId: string,
  { timeBlocks, lastSavedAt }: ConfirmScheduleTimeBlocksValues,
): Promise<Result<ConfirmedScheduleTimeBlockRow[]>> => {
  try {
    const earliestTimeBlock = sortTimeBlocksByStart(timeBlocks)[0];
    if (isNil(earliestTimeBlock)) {
      return err(new Error('確定する日程がありません'));
    }

    const supabase = await createDbClient();

    const { data: saved, error: savedError } = await supabase
      .from('game_schedule_time_blocks')
      .select('start_at, end_at, updated_at')
      .eq('session_id', sessionId);
    if (savedError) {
      logger.error`確定日程の取得エラー: ${savedError.message}`;
      return err(new Error(savedError.message));
    }
    const savedTimeBlocks = camelCaseRows(saved);
    if (hasNewPastTimeBlock(timeBlocks, savedTimeBlocks)) {
      // 残していた過ぎた時間帯を、ほかの画面が外していたら、開き直しを案内する
      return err(
        userFacingError(
          findLastSavedAt(savedTimeBlocks) === lastSavedAt
            ? PAST_TIME_BLOCK_MESSAGE
            : SCHEDULE_CONFLICT_MESSAGE,
        ),
      );
    }

    const scheduleTimeBlocks = timeBlocks.map((timeBlock, index) => ({
      gameScheduleTimeBlockId: ulid(),
      startAt: timeBlock.startAt,
      endAt: timeBlock.endAt,
      blockOrder: index + 1,
    }));

    const { data, error } = await supabase.rpc(
      'replace_confirmed_schedule_time_blocks',
      {
        p_session_id: sessionId,
        p_actor_user_id: actorUserId,
        p_time_blocks: scheduleTimeBlocks,
        p_schedule_date: earliestTimeBlock.startAt,
        p_last_saved_at: toLastSavedAtArgument(lastSavedAt),
      },
    );

    if (error?.code === SCHEDULE_CONFLICT_CODE) {
      return err(userFacingError(SCHEDULE_CONFLICT_MESSAGE));
    }
    if (error) {
      logger.error`確定日程置換RPCエラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok(
      toRecordArray(data).map(
        (row) => camelCaseKeys(row) as ConfirmedScheduleTimeBlockRow,
      ),
    );
  } catch (e) {
    logger.error`replaceConfirmedScheduleTimeBlocks 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 確定UI用のおすすめ候補を取得する
 * これからの提出日時が0件の場合は空配列を返す（UI側で不足表示）
 */
export const getScheduleRecommendations = async (
  sessionId: string,
): Promise<Result<RecommendationGroup[]>> => {
  try {
    const supabase = await createDbClient();

    const [
      { data: session, error: sessionError },
      { data: participants, error: participantsError },
      { data: availabilityTimeBlocks, error: availabilityTimeBlocksError },
    ] = await Promise.all([
      supabase
        .from('game_sessions')
        .select(
          'game_session_id, created_by_id, scenario:scenarios(min_playtime)',
        )
        .eq('game_session_id', sessionId)
        .maybeSingle(),
      supabase
        .from('session_participants')
        .select('user_id, participant_type')
        .eq('session_id', sessionId)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value),
      supabase
        .from('session_availability_time_blocks')
        .select('user_id, start_at, end_at')
        .eq('session_id', sessionId)
        .order('start_at', { ascending: true }),
    ]);

    if (sessionError) {
      logger.error`おすすめ取得(セッション)エラー: ${sessionError.message}`;
      return err(new Error(sessionError.message));
    }
    if (isNil(session)) {
      return err(new Error('セッションが見つかりません'));
    }
    if (participantsError) {
      logger.error`おすすめ取得(参加者)エラー: ${participantsError.message}`;
      return err(new Error(participantsError.message));
    }
    if (availabilityTimeBlocksError) {
      logger.error`おすすめ取得(提出日時)エラー: ${availabilityTimeBlocksError.message}`;
      return err(new Error(availabilityTimeBlocksError.message));
    }

    const timeBlocks = availabilityTimeBlocks ?? [];
    const members = buildScheduleMembers({
      participants: participants ?? [],
      hostUserId: session.created_by_id,
      userNames: new Map(),
      submittedUserIds: new Set(timeBlocks.map((block) => block.user_id)),
      currentUserId: null,
    });
    const participantUserIds = new Set(members.map((member) => member.userId));

    // 過ぎた時間は日程に選べないので、候補に含めない
    const timeBlocksForRecommendation = clipToFutureTimeBlocks(
      timeBlocks
        .filter((block) => participantUserIds.has(block.user_id))
        .map((block) => ({
          userId: block.user_id,
          startAt: block.start_at,
          endAt: block.end_at,
        })),
    );

    if (timeBlocksForRecommendation.length === 0) {
      return ok([]);
    }

    const minPlaytimeMinutes =
      ((session.scenario as { min_playtime?: number | null } | null)
        ?.min_playtime as number | null | undefined) ?? null;

    const recommendations = buildScheduleRecommendations({
      participants: members,
      timeBlocks: timeBlocksForRecommendation,
      minPlaytimeMinutes,
    });

    return ok(recommendations);
  } catch (e) {
    logger.error`getScheduleRecommendations 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
