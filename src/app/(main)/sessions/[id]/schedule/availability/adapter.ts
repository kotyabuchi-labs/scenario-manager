import { isNil, partition } from 'ramda';
import { ulid } from 'ulid';

import { isSessionManager } from '../../../participantAdapter';
import { findResentTimeBlocks } from '../resentTimeBlocks';
import {
  findLastSavedAt,
  SCHEDULE_CONFLICT_CODE,
  SCHEDULE_CONFLICT_MESSAGE,
  toLastSavedAtArgument,
} from '../scheduleConflict';

import { ParticipantStatuses } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';
import {
  hasNewPastTimeBlock,
  PAST_TIME_BLOCK_MESSAGE,
} from '@/lib/availability/timeBlockUtils';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import {
  camelCaseKeys,
  camelCaseRows,
  toRecord,
  toRecordArray,
} from '@/lib/supabase/transform';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';
import { err, ok, type Result } from '@/types/result';

import type {
  AvailabilityTimeBlockRow,
  AvailabilityTimeBlockWithUser,
  AvailabilityWorkspaceData,
} from './interface';
import type { SaveAvailabilityTimeBlocksValues } from './schema';

const logger = getAppLogger(['app', 'sessions', 'availability']);

/**
 * スケジュールを提出できるか（主催者か、観戦を含む確定した参加者）。
 * 確認できなかったときは、できないこと（false）と区別して例外を投げる。
 */
export const canSubmitAvailability = async (
  sessionId: string,
  userId: string,
): Promise<boolean> => {
  const supabase = await createDbClient();
  const [{ data: participant, error }, isManager] = await Promise.all([
    supabase
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
      .maybeSingle(),
    isSessionManager(sessionId, userId),
  ]);

  if (!isNil(error)) throw new Error(error.message);
  return !isNil(participant) || isManager;
};

/**
 * 提出UI / 確定UI で共通利用するワークスペース初期データを取得
 */
export const getAvailabilityWorkspaceData = async (
  sessionId: string,
  currentUserId: string,
): Promise<Result<AvailabilityWorkspaceData>> => {
  try {
    const supabase = await createDbClient();

    const { data: session, error: sessionError } = await supabase
      .from('game_sessions')
      .select(
        'game_session_id, session_name, created_by_id, manager_ids, rescheduled_at, scenario:scenarios(min_playtime)',
      )
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (sessionError) {
      logger.error`ワークスペース初期データ取得(セッション)エラー: ${sessionError.message}`;
      return err(new Error(sessionError.message));
    }

    if (isNil(session)) {
      return err(new Error('セッションが見つかりません'));
    }

    const [
      { data: participants, error: participantsError },
      { data: allTimeBlocks, error: allTimeBlocksError },
      { data: confirmedTimeBlocks, error: confirmedTimeBlocksError },
    ] = await Promise.all([
      supabase
        .from('session_participants')
        .select('user_id, participant_type, participant_status')
        .eq('session_id', sessionId)
        .in('participant_status', [
          ParticipantStatuses.CONFIRMED.value,
          ParticipantStatuses.WITHDRAWN.value,
        ]),
      supabase
        .from('session_availability_time_blocks')
        .select('*')
        .eq('session_id', sessionId)
        .order('start_at', { ascending: true }),
      supabase
        .from('game_schedule_time_blocks')
        .select('*')
        .eq('session_id', sessionId)
        .order('block_order', { ascending: true }),
    ]);

    if (participantsError) {
      logger.error`ワークスペース初期データ取得(参加者)エラー: ${participantsError.message}`;
      return err(new Error(participantsError.message));
    }
    if (allTimeBlocksError) {
      logger.error`ワークスペース初期データ取得(スケジュール)エラー: ${allTimeBlocksError.message}`;
      return err(new Error(allTimeBlocksError.message));
    }
    if (confirmedTimeBlocksError) {
      logger.error`ワークスペース初期データ取得(確定日程)エラー: ${confirmedTimeBlocksError.message}`;
      return err(new Error(confirmedTimeBlocksError.message));
    }

    const userIds = [
      ...new Set([
        session.created_by_id,
        ...(participants ?? []).map((participant) => participant.user_id),
      ]),
    ];
    const [confirmedParticipants, withdrawnParticipants] = partition(
      ({ participant_status }) =>
        participant_status === ParticipantStatuses.CONFIRMED.value,
      participants ?? [],
    );
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('user_id, user_name, image')
      .in('user_id', userIds);

    if (usersError) {
      logger.error`ワークスペース初期データ取得(ユーザー)エラー: ${usersError.message}`;
      return err(new Error(usersError.message));
    }

    const timeBlocks = allTimeBlocks ?? [];
    const userImages = new Map(
      (users ?? []).map((user) => [user.user_id, user.image]),
    );
    const userNames = new Map(
      (users ?? []).map((user) => [user.user_id, user.user_name]),
    );
    const members = buildScheduleMembers({
      participants: confirmedParticipants,
      session,
      userNames,
      submittedUserIds: new Set(timeBlocks.map(({ user_id }) => user_id)),
      currentUserId,
    }).map((member) => ({
      ...member,
      image: userImages.get(member.userId) ?? null,
    }));
    const membersById = new Map(
      members.map((member) => [member.userId, member]),
    );
    const myAvailabilityTimeBlocks: AvailabilityTimeBlockRow[] = [];
    const otherUserAvailabilityTimeBlocks: AvailabilityTimeBlockWithUser[] = [];
    for (const timeBlock of timeBlocks) {
      const member = membersById.get(timeBlock.user_id);
      if (isNil(member)) continue;

      const block = camelCaseKeys(timeBlock);
      if (member.isCurrentUser) {
        myAvailabilityTimeBlocks.push(block);
      } else {
        otherUserAvailabilityTimeBlocks.push({
          ...block,
          userName: member.userName,
          participantType: member.participantType,
          isHost: member.isHost,
        });
      }
    }

    // 主催者は参加を辞退しても主催者のままなので、members にいる人は除く
    const withdrawnMembers = withdrawnParticipants
      .filter(({ user_id }) => !membersById.has(user_id))
      .map(({ user_id }) => ({
        userId: user_id,
        userName: userNames.get(user_id) ?? WITHDRAWN_USER_NAME,
        image: userImages.get(user_id) ?? null,
        timeBlocks: timeBlocks
          .filter((timeBlock) => timeBlock.user_id === user_id)
          .map((timeBlock) => camelCaseKeys(timeBlock)),
      }))
      .filter((member) => member.timeBlocks.length > 0)
      .sort((a, b) => a.userName.localeCompare(b.userName, 'ja'));

    const scenarioRecord = toRecord(session.scenario);
    const minPlaytimeMinutes = isNil(session.scenario)
      ? null
      : ((scenarioRecord.min_playtime as number | null) ?? null);

    return ok({
      sessionId: session.game_session_id,
      sessionName: session.session_name,
      minPlaytimeMinutes,
      isRescheduling: !isNil(session.rescheduled_at),
      currentUserId,
      members,
      myAvailabilityTimeBlocks,
      myLastSubmittedAt: findLastSavedAt(myAvailabilityTimeBlocks),
      otherUserAvailabilityTimeBlocks,
      withdrawnMembers,
      confirmedScheduleTimeBlocks: toRecordArray(confirmedTimeBlocks).map(
        (timeBlock) =>
          camelCaseKeys(
            timeBlock,
          ) as AvailabilityWorkspaceData['confirmedScheduleTimeBlocks'][number],
      ),
    });
  } catch (e) {
    logger.error`getAvailabilityWorkspaceData 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 現在ユーザーがスケジュールを1件以上提出済みかどうか
 */
export const hasUserAvailabilitySubmission = async (
  sessionId: string,
  userId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { count, error } = await supabase
      .from('session_availability_time_blocks')
      .select('availability_time_block_id', { count: 'exact' })
      .limit(0)
      .eq('session_id', sessionId)
      .eq('user_id', userId);

    if (error) {
      logger.error`スケジュール提出有無取得エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok((count ?? 0) > 0);
  } catch (e) {
    logger.error`hasUserAvailabilitySubmission 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 自分のスケジュールを全置換で保存する（RPC でアトミック実行）
 */
export const replaceAvailabilityTimeBlocks = async (
  sessionId: string,
  userId: string,
  { timeBlocks, lastSavedAt }: SaveAvailabilityTimeBlocksValues,
  isResend = false,
): Promise<Result<AvailabilityTimeBlockRow[]>> => {
  try {
    const supabase = await createDbClient();

    const { data: saved, error: savedError } = await supabase
      .from('session_availability_time_blocks')
      .select('start_at, end_at, updated_at')
      .eq('session_id', sessionId)
      .eq('user_id', userId);
    if (savedError) {
      logger.error`提出済みスケジュールの取得エラー: ${savedError.message}`;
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

    const timeBlocksPayload = timeBlocks.map((timeBlock) => ({
      availabilityTimeBlockId: ulid(),
      startAt: timeBlock.startAt,
      endAt: timeBlock.endAt,
    }));

    const { data, error } = await supabase.rpc(
      'replace_availability_time_blocks',
      {
        p_session_id: sessionId,
        p_user_id: userId,
        p_time_blocks: timeBlocksPayload,
        p_last_saved_at: toLastSavedAtArgument(lastSavedAt),
      },
    );

    if (error?.code === SCHEDULE_CONFLICT_CODE && isResend) {
      // 送り直しで、保存済みの時間帯が送った内容と同じなら、前に送ったものが済んでいる
      const resent = await findResentTimeBlocks(
        supabase
          .from('session_availability_time_blocks')
          .select('*')
          .eq('session_id', sessionId)
          .eq('user_id', userId)
          .order('start_at', { ascending: true }),
        timeBlocks,
      );
      if (!isNil(resent)) return ok(camelCaseRows(resent));
    }
    if (error?.code === SCHEDULE_CONFLICT_CODE) {
      return err(userFacingError(SCHEDULE_CONFLICT_MESSAGE));
    }
    if (error) {
      logger.error`スケジュール置換RPCエラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok(
      toRecordArray(data).map(
        (timeBlock) => camelCaseKeys(timeBlock) as AvailabilityTimeBlockRow,
      ),
    );
  } catch (e) {
    logger.error`replaceAvailabilityTimeBlocks 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
