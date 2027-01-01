import { cache } from 'react';
import { equals, isNil, symmetricDifference } from 'ramda';

import { PARTICIPANT_ERROR_MESSAGES } from '../participantAdapter';
import { isSessionInState } from '../resentState';
import { PERMISSION_DENIED_CODE, PHASE_DENIED_CODE } from '../rpcErrorCodes';
import { PHASE_DENIED_MESSAGE } from '../sessionPhase';
import {
  BASIC_INFO_CONFLICT_MESSAGE,
  PLAYER_SLOTS_CONFLICT_MESSAGE,
  PLAYER_SLOTS_DENIED_MESSAGE,
} from './messages';
import {
  CHARACTER_SHEET_REQUEST_FAILED_MESSAGE,
  characterSheetRequestStatusSchema,
} from './schema';

import {
  ParticipantStatuses,
  ParticipantTypes,
  SchedulePhases,
  SessionPhases,
} from '@/db/enum';
import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import { parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import {
  formatSessionDateLong,
  getFirstSessionSchedule,
  getNewlyConfirmedTimeBlocks,
} from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import {
  camelCaseKeys,
  toRecord,
  toRecordArray,
} from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type {
  SessionDetail,
  SessionLink,
  TimelineEvent,
  User,
} from '../interface';
import type {
  CharacterSheetRequestStatus,
  PlayerSlotAssignment,
  PlayerSlotsValues,
  RescheduleValues,
  SessionBasicInfoValues,
  SessionLinkValues,
} from './schema';

const logger = getAppLogger(['app', 'sessions']);

const STALE_SESSION_MESSAGE =
  'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください';

// ========================================
// プライベートヘルパー: DB結果の変換関数
// ========================================

/** ユーザー参照（user_id, user_name）をキャメルケースに変換する */
const transformUserRef = (
  raw: unknown,
): Pick<User, 'userId' | 'userName'> | null => {
  if (isNil(raw)) return null;
  const obj = toRecord(raw);
  return { userId: obj.user_id as string, userName: obj.user_name as string };
};

/** 参加者リストを変換する（WITHDRAWN除外済み前提） */
const transformParticipants = (
  rawParticipants: Array<Record<string, unknown>>,
  { sheetUrlByUserId, slotByUserId }: PrivateFields,
) =>
  rawParticipants.map((p) => ({
    ...camelCaseKeys(p),
    characterSheetUrl: sheetUrlByUserId.get(String(p.user_id)) ?? null,
    playerSlot: slotByUserId.get(String(p.user_id)) ?? null,
    user: camelCaseKeys(toRecord(p.users)),
  }));

/** シナリオ（+system）を変換する */
const transformScenario = (raw: unknown) => {
  if (isNil(raw)) return null;
  const obj = toRecord(raw);
  return {
    ...camelCaseKeys(obj),
    system: camelCaseKeys(toRecord(obj.scenario_systems ?? obj.system)),
  };
};

/** リンクリストを変換する */
const transformLinks = (rawLinks: unknown): SessionLink[] =>
  toRecordArray(rawLinks).map((l) => camelCaseKeys(l) as SessionLink);

type PrivateFields = {
  sessionMemo: string | null;
  sheetUrlByUserId: ReadonlyMap<string, string | null>;
  slotByUserId: ReadonlyMap<string, number>;
};

const NO_PRIVATE_FIELDS: PrivateFields = {
  sessionMemo: null,
  sheetUrlByUserId: new Map(),
  slotByUserId: new Map(),
};

/** 閲覧者が見てよい値だけを取得する（GMメモは主催者、キャラシの URL は主催者と本人、PC 番号は進行役と本人）。 */
const getPrivateFields = async (
  sessionId: string,
): Promise<Result<PrivateFields>> => {
  const supabase = await createDbClient();
  const args = { p_session_id: sessionId };
  const [notes, participants, slots] = await Promise.all([
    supabase
      .rpc('get_session_manager_notes', args, { get: true })
      .select('session_memo')
      .maybeSingle(),
    supabase
      .rpc('get_session_participant_private_fields', args, { get: true })
      .select('user_id, character_sheet_url'),
    supabase
      .from('session_player_slots')
      .select('user_id, slot')
      .eq('session_id', sessionId),
  ]);
  const error = notes.error ?? participants.error ?? slots.error;
  if (!isNil(error)) {
    logger.error`主催者・本人だけの値の取得エラー（sessionId: ${sessionId}）: ${error.message}`;
    return err(new Error('セッションの情報を取得できませんでした'));
  }
  return ok({
    sessionMemo: notes.data?.session_memo ?? null,
    sheetUrlByUserId: new Map(
      (participants.data ?? []).map((row) => [
        row.user_id,
        row.character_sheet_url,
      ]),
    ),
    slotByUserId: new Map(
      (slots.data ?? []).map(({ user_id, slot }) => [user_id, slot]),
    ),
  });
};

// ========================================
// 公開関数
// ========================================

export class SessionNotFoundError extends Error {
  constructor() {
    super('セッションが見つかりません');
  }
}

/** セッション詳細を取得する。ページの本文とメタデータでは結果を共有する。 */
export const getSessionDetail = cache(
  async (
    sessionId: string,
    isSignedIn: boolean,
  ): Promise<Result<SessionDetail>> => {
    try {
      const supabase = await createDbClient({ sessionId });

      // 匿名ロールに確定日程テーブルの参照権限はない。公開詳細は
      // game_sessions.schedule_date を表示する。認証済みの閲覧では
      // RLSで許可された詳細枠だけを取得する。
      const scheduleTimeBlocksQuery = isSignedIn
        ? supabase
            .from('game_schedule_time_blocks')
            .select('*')
            .eq('session_id', sessionId)
            .order('block_order', { ascending: true })
        : Promise.resolve({ data: [], error: null });

      const [
        { data, error },
        { data: scheduleTimeBlocks, error: scheduleTimeBlocksError },
        privateFields,
      ] = await Promise.all([
        supabase
          .from('game_sessions')
          .select(`
          game_session_id, scenario_id, session_phase, keeper_id, created_at, updated_at,
          session_name, session_description, scheduled_at, recruited_player_count, tools,
          is_beginner_friendly, visibility, completed_at, created_by_id,
          max_participant_count, remaining_seat_count, schedule_date, schedule_phase,
          schedule_confirmed_at, manager_ids,
          keeper:users!game_sessions_keeper_id_users_user_id_fk(user_id, user_name),
          creator:users!game_sessions_created_by_id_fkey(user_id, user_name),
          scenarios(*, scenario_systems(*)),
          session_participants(
            session_id, user_id, participant_type, participant_status, created_at,
            updated_at, applied_at, approved_at, has_character_sheet,
            users(user_id, user_name, nickname, image)
          ),
          session_links(*)
        `)
          .eq('game_session_id', sessionId)
          .maybeSingle(),
        scheduleTimeBlocksQuery,
        isSignedIn ? getPrivateFields(sessionId) : ok(NO_PRIVATE_FIELDS),
      ]);

      if (error) {
        logger.error`セッション詳細取得エラー: ${error.message}`;
        return err(new Error(error.message));
      }
      if (scheduleTimeBlocksError) {
        logger.error`セッション詳細取得(確定日程)エラー: ${scheduleTimeBlocksError.message}`;
        return err(new Error(scheduleTimeBlocksError.message));
      }

      if (!privateFields.success) return privateFields;

      if (isNil(data)) {
        return err(new SessionNotFoundError());
      }

      const creator = transformUserRef(data.creator);
      if (isNil(creator)) {
        return err(new Error('作成者情報が見つかりません'));
      }

      const rawParticipants = toRecordArray(data.session_participants).filter(
        (p) => p.participant_status !== 'WITHDRAWN',
      );

      const sessionBase = camelCaseKeys(toRecord(data));

      // camelCaseKeys の戻り型は CamelCaseKeys<Record<string, unknown>> のため
      // SessionDetail へのアサーションが必要。各リレーションフィールドは
      // 上記の transform ヘルパーで型安全に変換済み。
      const sessionDetail = {
        ...sessionBase,
        sessionMemo: privateFields.data.sessionMemo,
        scenario: transformScenario(data.scenarios),
        scheduleTimeBlocks: toRecordArray(scheduleTimeBlocks).map(
          (block) =>
            camelCaseKeys(block) as SessionDetail['scheduleTimeBlocks'][number],
        ),
        participants: transformParticipants(
          rawParticipants,
          privateFields.data,
        ),
        links: transformLinks(data.session_links),
        keeper: transformUserRef(data.keeper),
        creator,
      } as SessionDetail;

      return ok(sessionDetail);
    } catch (e) {
      logger.error`getSessionDetail 予期しないエラー: ${e}`;
      return err(e instanceof Error ? e : new Error('Unknown error'));
    }
  },
);

/**
 * セッション詳細からタイムラインを生成する（DBクエリなしの純粋変換）
 * getSessionDetail の結果を受け取り、重複クエリを排除する
 */
export const buildSessionTimeline = (
  session: SessionDetail,
): TimelineEvent[] => {
  const events: TimelineEvent[] = [];

  // セッション作成イベント
  events.push({
    type: 'created',
    date: session.createdAt,
    description: 'セッションを作成',
  });

  // 参加申請・承認イベント
  for (const participant of session.participants) {
    const actor: Pick<User, 'userId' | 'userName'> = {
      userId: participant.user.userId,
      userName: participant.user.userName,
    };

    const name = participant.user.nickname ?? actor.userName;

    if (!isNil(participant.appliedAt)) {
      events.push({
        type: 'applied',
        date: participant.appliedAt,
        actor,
        description: `${name}さんが参加を申請`,
      });
    }

    if (!isNil(participant.approvedAt)) {
      events.push({
        type: 'approved',
        date: participant.approvedAt,
        actor,
        description: `${name}さんの参加を承認`,
      });
    }
  }

  // 日程確定イベント
  if (
    session.schedulePhase === SchedulePhases.CONFIRMED.value &&
    !isNil(session.scheduleConfirmedAt)
  ) {
    const schedule = getFirstSessionSchedule(
      getNewlyConfirmedTimeBlocks(
        session.scheduleTimeBlocks,
        session.scheduleConfirmedAt,
      ),
      session.scheduleDate,
    );
    if (schedule) {
      const dateLabel = formatSessionDateLong(schedule.date);
      const timeLabel = schedule.startTime?.replace(/^0/, '') ?? '';
      events.push({
        type: 'date_confirmed',
        date: session.scheduleConfirmedAt,
        description: `日程を${dateLabel}${timeLabel}に確定`,
      });
    }
  }

  // セッション完了イベント
  if (
    session.sessionPhase === SessionPhases.COMPLETED.value &&
    !isNil(session.completedAt)
  ) {
    events.push({
      type: 'completed',
      date: session.completedAt,
      description: 'セッションを完了',
    });
  }

  return events.sort((a, b) => {
    const byDate =
      parseTimestamp(b.date).getTime() - parseTimestamp(a.date).getTime();
    if (byDate !== 0) return byDate;

    // 作成時の自動承認は同時刻に記録されるため、作成を最後に表示する。
    return Number(a.type === 'created') - Number(b.type === 'created');
  });
};

/**
 * セッションの現在のフェーズを取得する
 */
export const getSessionPhase = async (
  sessionId: string,
): Promise<Result<string>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('game_sessions')
      .select('session_phase')
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (error) {
      logger.error`セッションフェーズ取得エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    if (isNil(data)) {
      return err(userFacingError('セッションが見つかりません'));
    }

    return ok(data.session_phase);
  } catch (e) {
    logger.error`getSessionPhase 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションフェーズを更新する（楽観的ロック付き）
 * 認可チェックは呼び出し元の Action 側で実施済み
 */
export const updateSessionPhase = async (
  sessionId: string,
  phase: Database['public']['Enums']['session_phase'],
  expectedUpdatedAt: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { data: updatedSessions, error } = await supabase
      .from('game_sessions')
      .update({ session_phase: phase })
      .eq('game_session_id', sessionId)
      .eq('updated_at', expectedUpdatedAt)
      .select('game_session_id');

    if (error) {
      logger.error`セッションフェーズ更新エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    if (!updatedSessions || updatedSessions.length === 0) {
      return err(userFacingError(STALE_SESSION_MESSAGE));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`updateSessionPhase 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションを完了する（楽観的ロック付き）
 * 認可チェックは呼び出し元の Action 側で実施済み
 */
export const completeSession = async (
  sessionId: string,
  expectedUpdatedAt: string,
  note?: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const updatePayload: {
      session_phase: 'COMPLETED';
      completed_at: string;
      completion_note?: string;
    } = {
      session_phase: 'COMPLETED',
      completed_at: new Date().toISOString(),
    };
    if (note) {
      updatePayload.completion_note = note;
    }

    const { data: updatedSessions, error } = await supabase
      .from('game_sessions')
      .update(updatePayload)
      .eq('game_session_id', sessionId)
      .eq('updated_at', expectedUpdatedAt)
      .select('game_session_id');

    if (error) {
      logger.error`セッション完了処理エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    if (!updatedSessions || updatedSessions.length === 0) {
      return err(userFacingError(STALE_SESSION_MESSAGE));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`completeSession 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 応答が届かずに送り直された完了が断られたときに、前に送ったものが済んでいて、
 * 同じメモで完了になっているかを調べる。調べられなければ false
 */
export const isCompletedWithNote = async (
  sessionId: string,
  note?: string,
): Promise<boolean> => {
  const isCompleted = await isSessionInState(sessionId, {
    session_phase: SessionPhases.COMPLETED.value,
  });
  if (!isCompleted) return false;
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .rpc(
      'get_session_manager_notes',
      { p_session_id: sessionId },
      { get: true },
    )
    .select('completion_note')
    .maybeSingle();
  if (!isNil(error)) {
    logger.error`送り直しのあとの完了メモの取得エラー: ${error.message}`;
    return false;
  }
  return (data?.completion_note ?? '') === (note ?? '');
};

/**
 * 応答が届かずに送り直された再調整が断られたときに、前に送ったものが済んでいて、
 * 残すと選んだ日程だけで調整中に戻っているかを調べる。調べられなければ false
 */
export const isRescheduledWith = async (
  sessionId: string,
  keptTimeBlockIds: string[],
): Promise<boolean> => {
  const isAdjusting = await isSessionInState(sessionId, {
    schedule_phase: SchedulePhases.ADJUSTING.value,
  });
  if (!isAdjusting) return false;
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('game_schedule_time_blocks')
    .select('game_schedule_time_block_id')
    .eq('session_id', sessionId);
  if (!isNil(error)) {
    logger.error`送り直しのあとの日程の取得エラー: ${error.message}`;
    return false;
  }
  const remainingIds = (data ?? []).map(
    (row) => row.game_schedule_time_block_id,
  );
  return symmetricDifference(remainingIds, keptTimeBlockIds).length === 0;
};

// 残す日程に、そのセッションの過ぎた日程でないものが混ざっているときに、RPC が返す SQLSTATE
const INVALID_KEPT_TIME_BLOCK_CODE = '22023';

/**
 * 確定した日程を取り消し、残すと選んだ過ぎた日程だけを残して、日程の調整中に戻す。
 * 主催者とセッションの状態の確認、日程とフェーズの更新、参加者への通知を、DB の関数1回で行う
 */
export const rescheduleSession = async (
  sessionId: string,
  { keptTimeBlockIds, message }: RescheduleValues,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('reschedule_session', {
      p_session_id: sessionId,
      p_kept_time_block_ids: keptTimeBlockIds,
      p_message: message,
    });

    if (error?.code === PHASE_DENIED_CODE) {
      return err(userFacingError(PHASE_DENIED_MESSAGE));
    }
    // 確かめたあとに主催者でなくなった人の操作
    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    // ダイアログを開いたあとに、ほかの画面で日程が確定し直されている
    if (error?.code === INVALID_KEPT_TIME_BLOCK_CODE) {
      return err(userFacingError(STALE_SESSION_MESSAGE));
    }
    if (!isNil(error)) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

// ほかの進行役が先に番号を変えているときと、終わったセッションや確定したプレイヤーでない人の番号を
// 保存しようとしたときに、RPC が返す SQLSTATE
const SLOTS_CONFLICT_CODE = 'PT409';
const SLOTS_DENIED_CODE = '22023';

/** 応答が届かずに送り直されたときに、いまの番号がもう送った番号と同じか（前に送ったものが済んでいるか） */
const hasPlayerSlots = async (
  sessionId: string,
  slots: PlayerSlotAssignment[],
): Promise<boolean> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('session_player_slots')
    .select('user_id, slot')
    .eq('session_id', sessionId);
  if (!isNil(error)) throw new Error(error.message);
  const saved = (data ?? []).map(({ user_id, slot }) => ({
    userId: user_id,
    slot,
  }));
  return equals(toSlotsArgument(saved), toSlotsArgument(slots));
};

const toSlotsArgument = (assignments: PlayerSlotAssignment[]) =>
  Object.fromEntries(assignments.map(({ userId, slot }) => [userId, slot]));

/**
 * プレイヤーの PC 番号を、全員分まとめて保存する。
 * 進行役かとセッションの状態の確認、先に変えられていないかの確認、保存を、DB の関数1回で行う
 */
export const savePlayerSlots = async (
  sessionId: string,
  { base, slots }: PlayerSlotsValues,
  isResend = false,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('save_session_player_slots', {
      p_session_id: sessionId,
      p_base: toSlotsArgument(base),
      p_slots: toSlotsArgument(slots),
    });

    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (error?.code === SLOTS_CONFLICT_CODE) {
      return isResend && (await hasPlayerSlots(sessionId, slots))
        ? ok(undefined)
        : err(userFacingError(PLAYER_SLOTS_CONFLICT_MESSAGE));
    }
    if (error?.code === SLOTS_DENIED_CODE) {
      return err(userFacingError(PLAYER_SLOTS_DENIED_MESSAGE));
    }
    if (!isNil(error)) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションメモを更新する（session_memo カラムを使用）
 * 認可チェックは呼び出し元の Action 側（isSessionManager）で実施済み
 */
export const updateSessionMemo = async (
  sessionId: string,
  memo: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const { error } = await supabase
      .from('game_sessions')
      .update({ session_memo: memo || null })
      .eq('game_session_id', sessionId);

    if (error) {
      logger.error`セッションメモ更新エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`updateSessionMemo 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 基本情報の入力を、セッションの列の値にする */
export const toBasicInfoColumns = (data: SessionBasicInfoValues) => ({
  session_name: data.sessionName,
  session_description: data.sessionDescription,
  max_participant_count: data.maxParticipantCount,
  is_beginner_friendly: data.isBeginnerFriendly,
  visibility: data.visibility,
  scenario_id: data.scenarioId,
});

/**
 * セッション基本情報を更新する（楽観的ロック + remaining_seat_count 同期）
 * 認可チェックは呼び出し元の Action 側（isSessionManager）で実施済み
 */
export const updateSessionBasicInfo = async (
  sessionId: string,
  data: SessionBasicInfoValues,
  expectedUpdatedAt: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // 残りの席は、確定したプレイヤーだけを数えて決める（GM と観戦者は席を使わない）。
    // 上限が 0（制限なし）のときは 0 にする
    let remainingSeatCount = 0;
    if (data.maxParticipantCount > 0) {
      const { count, error: countError } = await supabase
        .from('session_participants')
        .select('user_id', { count: 'exact' })
        .eq('session_id', sessionId)
        .eq('participant_type', ParticipantTypes.PLAYER.value)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
        .limit(0);

      if (countError) {
        logger.error`参加者数取得エラー: ${countError.message}`;
        return err(new Error(countError.message));
      }

      remainingSeatCount = data.maxParticipantCount - (count ?? 0);
      if (remainingSeatCount < 0) {
        return err(
          userFacingError('参加上限を現在の参加者数以下に設定できません'),
        );
      }
    }

    const { data: updatedSessions, error } = await supabase
      .from('game_sessions')
      .update({
        ...toBasicInfoColumns(data),
        remaining_seat_count: remainingSeatCount,
      })
      .eq('game_session_id', sessionId)
      .eq('updated_at', expectedUpdatedAt)
      .select('game_session_id');

    if (error) {
      // FK違反（存在しないシナリオID）: PostgreSQL error code 23503
      if (error.code === '23503') {
        return err(userFacingError('指定されたシナリオが見つかりません'));
      }
      logger.error`基本情報更新エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    if (!updatedSessions || updatedSessions.length === 0) {
      return err(userFacingError(BASIC_INFO_CONFLICT_MESSAGE));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`updateSessionBasicInfo 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションリンクを追加または更新する（newLinkId があれば、その ID で追加する）
 */
export const upsertSessionLink = async (
  sessionId: string,
  { linkId, linkType, url, label }: SessionLinkValues,
  newLinkId: string | null,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const values = { link_type: linkType, url, label: label ?? null };

    if (isNil(newLinkId)) {
      if (isNil(linkId)) return err(new Error('更新するリンクがありません'));
      // 更新（session_id も一致確認して IDOR を防止）
      const { error } = await supabase
        .from('session_links')
        .update(values)
        .eq('link_id', linkId)
        .eq('session_id', sessionId)
        .select('link_id')
        .single();
      return isNil(error) ? ok(undefined) : err(new Error(error.message));
    }

    const { error } = await supabase
      .from('session_links')
      .insert({ link_id: newLinkId, session_id: sessionId, ...values });
    if (isNil(error)) return ok(undefined);
    if (!isUniqueViolation(error, 'session_links_pkey')) {
      return err(new Error(error.message));
    }

    // このセッションに同じ ID のリンクがあれば、前に送ったものが済んでいる
    const { data: sent, error: sentError } = await supabase
      .from('session_links')
      .select('link_id')
      .eq('link_id', newLinkId)
      .eq('session_id', sessionId)
      .maybeSingle();
    if (!isNil(sentError)) return err(new Error(sentError.message));
    return isNil(sent) ? err(idTakenError()) : ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションリンクを削除する
 */
export const deleteSessionLink = async (
  sessionId: string,
  linkId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const { error } = await supabase
      .from('session_links')
      .delete()
      .eq('link_id', linkId)
      .eq('session_id', sessionId);

    if (error) {
      logger.error`セッションリンク削除エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`deleteSessionLink 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * キャラクターシートURLを更新する
 */
export const updateCharacterSheetUrl = async (
  sessionId: string,
  userId: string,
  url: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const { error } = await supabase
      .from('session_participants')
      .update({ character_sheet_url: url || null })
      .eq('session_id', sessionId)
      .eq('user_id', userId);

    if (error) {
      logger.error`キャラクターシートURL更新エラー: ${error.message}`;
      return err(new Error(error.message));
    }

    return ok(undefined);
  } catch (e) {
    logger.error`updateCharacterSheetUrl 予期しないエラー: ${e}`;
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 未登録の確定したプレイヤーに、キャラシの登録を依頼する通知を作る。
 * 権限・1日1回・促す相手の有無は RPC が確かめる
 */
export const requestCharacterSheets = async (
  sessionId: string,
): Promise<Result<CharacterSheetRequestStatus>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('request_character_sheets', {
      p_session_id: sessionId,
    });
    if (error) {
      // RPC の英語のメッセージは画面に出さず、ログにだけ残す
      logger.error`キャラシの依頼RPCエラー: ${error.message}`;
      return err(userFacingError(CHARACTER_SHEET_REQUEST_FAILED_MESSAGE));
    }
    const parsed = characterSheetRequestStatusSchema.safeParse(data);
    if (!parsed.success) {
      logger.error`キャラシの依頼RPCの戻り値が不正: ${data}`;
      return err(userFacingError('キャラシの依頼の結果を読めませんでした'));
    }
    return ok(parsed.data);
  } catch (e) {
    logger.error`requestCharacterSheets 予期しないエラー: ${e}`;
    return err(userFacingError(CHARACTER_SHEET_REQUEST_FAILED_MESSAGE));
  }
};
