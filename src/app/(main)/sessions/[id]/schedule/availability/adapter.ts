import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { isSessionManager } from '../../../participantAdapter';

import { ParticipantStatuses } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import {
  camelCaseKeys,
  toRecord,
  toRecordArray,
} from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockRow,
  AvailabilityTimeBlockWithUser,
  AvailabilityWorkspaceData,
} from './interface';

const logger = getAppLogger(['app', 'sessions', 'availability']);

const THIRTY_MINUTES_MS = 30 * 60 * 1000;

const hasThirtyMinuteBoundary = (value: string): boolean => {
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time % THIRTY_MINUTES_MS === 0;
};

const isOverlapping = (
  a: AvailabilityTimeBlockInput,
  b: AvailabilityTimeBlockInput,
): boolean => {
  const aStart = new Date(a.startAt).getTime();
  const aEnd = new Date(a.endAt).getTime();
  const bStart = new Date(b.startAt).getTime();
  const bEnd = new Date(b.endAt).getTime();
  return aStart < bEnd && bStart < aEnd;
};

const validateAvailabilityTimeBlocks = (
  timeBlocks: AvailabilityTimeBlockInput[],
): Result<void> => {
  for (const timeBlock of timeBlocks) {
    const startMs = new Date(timeBlock.startAt).getTime();
    const endMs = new Date(timeBlock.endAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      return err(userFacingError('日時形式が不正です'));
    }
    if (startMs >= endMs) {
      return err(
        userFacingError('開始日時は終了日時より前である必要があります'),
      );
    }
    if (
      !hasThirtyMinuteBoundary(timeBlock.startAt) ||
      !hasThirtyMinuteBoundary(timeBlock.endAt)
    ) {
      return err(userFacingError('日時は30分単位で指定してください'));
    }
  }

  const sorted = [...timeBlocks].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1];
    const current = sorted[index];
    if (isNil(prev) || isNil(current)) {
      continue;
    }
    if (isOverlapping(prev, current)) {
      return err(userFacingError('スケジュール同士が重複しています'));
    }
  }

  return ok(undefined);
};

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
        'game_session_id, session_name, created_by_id, scenario:scenarios(min_playtime)',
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
        .select('user_id, participant_type')
        .eq('session_id', sessionId)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value),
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
      logger.error`ワークスペース初期データ取得(確定済み参加者)エラー: ${participantsError.message}`;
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

    const confirmedParticipants = participants ?? [];
    const userIds = [
      ...new Set([
        session.created_by_id,
        ...confirmedParticipants.map((participant) => participant.user_id),
      ]),
    ];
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
    const members = buildScheduleMembers({
      participants: confirmedParticipants,
      hostUserId: session.created_by_id,
      userNames: new Map(
        (users ?? []).map((user) => [user.user_id, user.user_name]),
      ),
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
    let myLastSubmittedAt: AvailabilityTimeBlockRow['updatedAt'] | null = null;
    for (const timeBlock of timeBlocks) {
      const member = membersById.get(timeBlock.user_id);
      if (isNil(member)) continue;

      const block = camelCaseKeys(timeBlock);
      if (member.isCurrentUser) {
        myAvailabilityTimeBlocks.push(block);
        if (
          isNil(myLastSubmittedAt) ||
          Date.parse(block.updatedAt) > Date.parse(myLastSubmittedAt)
        ) {
          myLastSubmittedAt = block.updatedAt;
        }
      } else {
        otherUserAvailabilityTimeBlocks.push({
          ...block,
          userName: member.userName,
          participantType: member.participantType,
          isHost: member.isHost,
        });
      }
    }

    const scenarioRecord = toRecord(session.scenario);
    const minPlaytimeMinutes = isNil(session.scenario)
      ? null
      : ((scenarioRecord.min_playtime as number | null) ?? null);

    return ok({
      sessionId: session.game_session_id,
      sessionName: session.session_name,
      minPlaytimeMinutes,
      currentUserId,
      members,
      myAvailabilityTimeBlocks,
      myLastSubmittedAt,
      otherUserAvailabilityTimeBlocks,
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
  timeBlocks: AvailabilityTimeBlockInput[],
): Promise<Result<AvailabilityTimeBlockRow[]>> => {
  try {
    const validation = validateAvailabilityTimeBlocks(timeBlocks);
    if (!validation.success) {
      return err(validation.error);
    }

    const supabase = await createDbClient();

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
      },
    );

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
