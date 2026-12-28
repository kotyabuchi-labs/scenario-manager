import { isNil } from 'ramda';

import { PERMISSION_DENIED_CODE, PHASE_DENIED_CODE } from './rpcErrorCodes';
import { isEndedPhase, PHASE_DENIED_MESSAGE } from './sessionPhase';

import { ParticipantStatuses, SessionPhases } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { SessionParticipantRow } from '@/db/helpers';
import type { Enums } from '@/db/types';

const logger = getAppLogger(['app', 'sessions']);

/**
 * セッションの主催者かどうかを確認する。
 * 確認できなかったときは、権限が無い（false）と区別できるように例外を投げる
 */
export const isSessionManager = async (
  sessionId: string,
  userId: string,
): Promise<boolean> => {
  const supabase = await createDbClient();
  const { data: session, error } = await supabase
    .from('game_sessions')
    .select('manager_ids')
    .eq('game_session_id', sessionId)
    .maybeSingle();

  if (error) {
    logger.error`isSessionManager DBエラー: ${error.message}`;
    throw new Error('セッションの管理者かどうかを確認できませんでした');
  }

  return session?.manager_ids.includes(userId) ?? false;
};

/**
 * 参加申請入力型
 */
export type ApplyToSessionInput = {
  participantType: 'KEEPER' | 'PLAYER' | 'SPECTATOR';
  applicationMessage?: string | null | undefined;
};

/**
 * 参加者情報型（Supabase生成型から導出）
 */
export type ParticipantResult = Pick<
  SessionParticipantRow,
  'sessionId' | 'userId' | 'participantType' | 'participantStatus'
>;

/**
 * セッションキャンセル結果型
 */
export type CancelSessionResult = {
  gameSessionId: string;
  sessionPhase: string;
};

/**
 * エラーメッセージ定数
 */
export const PARTICIPANT_ERROR_MESSAGES = {
  ALREADY_APPLIED: 'すでに申請済みです',
  RECRUITMENT_CLOSED: 'このセッションは募集を終了しています',
  SESSION_NOT_FOUND: 'セッションが見つかりません',
  NO_PERMISSION: 'この操作を行う権限がありません',
  ALREADY_PROCESSED: 'この申請は既に処理済みです',
  ROLE_CHANGED:
    '申請の枠が変わっています。画面を読み込み直して確かめてください',
  CANNOT_WITHDRAW: 'このセッションからは辞退できません',
  ALREADY_PARTICIPANT:
    'この利用者はすでに参加しているか、参加を申請しています。画面を読み込み直して確かめてください',
  KEEPER_TAKEN: 'GM はもう決まっています。画面を読み込み直して確かめてください',
  ALREADY_LEFT:
    'この利用者はもう参加していません。画面を読み込み直して確かめてください',
  NOT_PARTICIPANT: 'このセッションに参加していません',
  USE_WITHDRAW: '承認済みの申請は取り消せません。辞退してください',
  NO_SEATS_LEFT: '残りのプレイヤー募集席がありません',
  COMPLETED_CANNOT_CANCEL: '完了済みのセッションはキャンセルできません',
  ALREADY_CANCELLED: 'このセッションは既にキャンセル済みです',
  PARTICIPANT_NOT_FOUND: '参加申請が見つかりません',
  ALREADY_WITHDRAWN: '辞退済みの申請は取り消せません',
  NO_PENDING_APPLICATIONS:
    '承認待ちの申請はもうありません。画面を読み込み直して確かめてください',
} as const;

/**
 * セッションに参加申請する
 */
export const applyToSession = async (
  sessionId: string,
  userId: string,
  input: ApplyToSessionInput,
): Promise<Result<ParticipantResult>> => {
  try {
    const supabase = await createDbClient({ sessionId });

    // セッションの存在確認
    const { data: session } = await supabase
      .from('game_sessions')
      .select('game_session_id, session_phase')
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (isNil(session)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.SESSION_NOT_FOUND));
    }

    // 募集中かどうか確認
    if (session.session_phase !== SessionPhases.RECRUITING.value) {
      return err(
        userFacingError(PARTICIPANT_ERROR_MESSAGES.RECRUITMENT_CLOSED),
      );
    }

    // 既に申請済みかどうか確認
    const { data: existingParticipant } = await supabase
      .from('session_participants')
      .select('session_id, participant_status')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!isNil(existingParticipant)) {
      // 辞退済みの場合は再申請を許可（WITHDRAWN → PENDING に復帰）
      if (
        existingParticipant.participant_status ===
        ParticipantStatuses.WITHDRAWN.value
      ) {
        const { error: updateError } = await supabase
          .from('session_participants')
          .update({
            participant_type: input.participantType,
            participant_status: ParticipantStatuses.PENDING.value,
            application_message: input.applicationMessage ?? null,
            applied_at: new Date().toISOString(),
            withdrawal_reason: null,
          })
          .eq('session_id', sessionId)
          .eq('user_id', userId);

        if (updateError) {
          logger.error`再申請更新エラー: ${updateError.message}`;
          return err(new Error(updateError.message));
        }

        return ok({
          sessionId,
          userId,
          participantType: input.participantType,
          participantStatus: ParticipantStatuses.PENDING.value,
        });
      }
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_APPLIED));
    }

    // 参加申請を作成
    const { error: insertError } = await supabase
      .from('session_participants')
      .insert({
        session_id: sessionId,
        user_id: userId,
        participant_type: input.participantType,
        participant_status: ParticipantStatuses.PENDING.value,
        application_message: input.applicationMessage ?? null,
        applied_at: new Date().toISOString(),
      });

    if (insertError) {
      logger.error`参加申請作成エラー: ${insertError.message}`;
      return err(new Error(insertError.message));
    }

    return ok({
      sessionId: sessionId,
      userId: userId,
      participantType: input.participantType,
      participantStatus: ParticipantStatuses.PENDING.value,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 承認・拒否を受け付けるセッションか確かめ、承認に要る席の情報を返す。 */
const getReviewableSession = async (sessionId: string) => {
  const supabase = await createDbClient();
  const { data: session, error } = await supabase
    .from('game_sessions')
    .select('session_phase, max_participant_count, remaining_seat_count')
    .eq('game_session_id', sessionId)
    .maybeSingle();

  if (!isNil(error)) {
    logger.error`申請を受け付けるセッションの取得エラー: ${error.message}`;
    return err(new Error(error.message));
  }
  if (isNil(session)) {
    return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.SESSION_NOT_FOUND));
  }
  if (isEndedPhase(session.session_phase)) {
    return err(userFacingError(PHASE_DENIED_MESSAGE));
  }
  return ok(session);
};

/**
 * 参加申請を承認する。participantType は、主催者が画面で見ていた申請の枠。
 */
export const approveApplication = async (
  sessionId: string,
  applicantUserId: string,
  participantType: Enums<'participant_type'>,
  gmUserId: string,
): Promise<Result<ParticipantResult>> => {
  try {
    const supabase = await createDbClient();

    // GMかどうか確認（参加申請データの取得より先に認可チェック）
    const isGM = await isSessionManager(sessionId, gmUserId);
    if (!isGM) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }

    const session = await getReviewableSession(sessionId);
    if (!session.success) return session;

    // 参加申請の存在確認
    const { data: participant } = await supabase
      .from('session_participants')
      .select('participant_type, participant_status')
      .eq('session_id', sessionId)
      .eq('user_id', applicantUserId)
      .maybeSingle();

    if (isNil(participant)) {
      return err(
        userFacingError(PARTICIPANT_ERROR_MESSAGES.PARTICIPANT_NOT_FOUND),
      );
    }

    // 辞退済みの場合は承認不可
    if (
      participant.participant_status === ParticipantStatuses.WITHDRAWN.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_WITHDRAWN));
    }

    // 既に処理済みかどうか確認
    if (
      participant.participant_status === ParticipantStatuses.CONFIRMED.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_PROCESSED));
    }

    // 主催者が見ていた枠と違う枠では、確かめずに承認したことになるので受け付けない
    if (participant.participant_type !== participantType) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ROLE_CHANGED));
    }

    // 上限のあるセッションでは、プレイヤーの承認に残りの席が要る（上限 0 は制限なし）
    if (
      participant.participant_type === 'PLAYER' &&
      session.data.max_participant_count > 0 &&
      session.data.remaining_seat_count <= 0
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_SEATS_LEFT));
    }

    // 承認処理（上の確認のあとに本人が辞退した・ほかの主催者が処理した申請は変えない）
    const { data: approved, error: updateError } = await supabase
      .from('session_participants')
      .update({
        participant_status: ParticipantStatuses.CONFIRMED.value,
        approved_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('user_id', applicantUserId)
      .eq('participant_type', participantType)
      .eq('participant_status', ParticipantStatuses.PENDING.value)
      .select('user_id')
      .maybeSingle();

    if (updateError) {
      logger.error`参加申請承認エラー: ${updateError.message}`;
      return err(new Error(updateError.message));
    }
    if (isNil(approved)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_PROCESSED));
    }

    return ok({
      sessionId: sessionId,
      userId: applicantUserId,
      participantType: participant.participant_type,
      participantStatus: ParticipantStatuses.CONFIRMED.value,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 参加申請を拒否する
 */
export const rejectApplication = async (
  sessionId: string,
  applicantUserId: string,
  gmUserId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // GMかどうか確認（認可チェックをデータアクセスより先に実施）
    const isGM = await isSessionManager(sessionId, gmUserId);
    if (!isGM) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }

    const session = await getReviewableSession(sessionId);
    if (!session.success) return session;

    // 参加申請の存在確認
    const { data: participant } = await supabase
      .from('session_participants')
      .select('session_id, participant_status')
      .eq('session_id', sessionId)
      .eq('user_id', applicantUserId)
      .maybeSingle();

    if (isNil(participant)) {
      return err(
        userFacingError(PARTICIPANT_ERROR_MESSAGES.PARTICIPANT_NOT_FOUND),
      );
    }

    // 承認済み参加者は拒否できない（辞退フローを案内）
    if (
      participant.participant_status === ParticipantStatuses.CONFIRMED.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.USE_WITHDRAW));
    }

    // 申請中の行だけを削除する（辞退の記録と、ほかの主催者が承認した参加者は残す）
    const { data: rejected, error: deleteError } = await supabase
      .from('session_participants')
      .delete()
      .eq('session_id', sessionId)
      .eq('user_id', applicantUserId)
      .eq('participant_status', ParticipantStatuses.PENDING.value)
      .select('user_id')
      .maybeSingle();

    if (deleteError) {
      logger.error`参加申請拒否エラー: ${deleteError.message}`;
      return err(new Error(deleteError.message));
    }
    if (isNil(rejected)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_PROCESSED));
    }

    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 承認待ちの申請をすべて拒否し、断った件数を返す。
 * 主催者とセッションの状態の確認、拒否、申請者への通知を、DB の関数1回で行う
 */
export const rejectPendingApplications = async (
  sessionId: string,
  reason: string,
): Promise<Result<number>> => {
  try {
    const supabase = await createDbClient();
    const { data: rejectedCount, error } = await supabase.rpc(
      'reject_pending_applications',
      { p_session_id: sessionId, p_reason: reason },
    );

    if (error?.code === PHASE_DENIED_CODE) {
      return err(userFacingError(PHASE_DENIED_MESSAGE));
    }
    if (!isNil(error) || isNil(rejectedCount)) {
      return err(new Error(error?.message ?? '拒否した件数を読めませんでした'));
    }
    if (rejectedCount === 0) {
      return err(
        userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PENDING_APPLICATIONS),
      );
    }
    return ok(rejectedCount);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 参加していない利用者を、確定した参加者として加える。
 * 主催者とセッションの状態の確認、参加・席・GM の更新、本人への通知を、DB の関数1回で行う
 */
export const addParticipant = async (
  sessionId: string,
  userId: string,
  participantType: Enums<'participant_type'>,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { data: status, error } = await supabase.rpc(
      'add_session_participant',
      {
        p_session_id: sessionId,
        p_user_id: userId,
        p_participant_type: participantType,
      },
    );

    if (error?.code === PHASE_DENIED_CODE) {
      return err(userFacingError(PHASE_DENIED_MESSAGE));
    }
    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (error?.message === PARTICIPANT_ERROR_MESSAGES.NO_SEATS_LEFT) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_SEATS_LEFT));
    }
    if (!isNil(error)) return err(new Error(error.message));
    switch (status) {
      case 'ADDED':
        return ok(undefined);
      case 'ALREADY_PARTICIPANT':
        return err(
          userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_PARTICIPANT),
        );
      case 'KEEPER_TAKEN':
        return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.KEEPER_TAKEN));
      default:
        return err(
          new Error(`参加者を加えた結果を読めませんでした: ${status}`),
        );
    }
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 確定した参加者を外す。
 * 主催者とセッションの状態の確認、参加の取り消し、本人への通知を、DB の関数1回で行う
 */
export const removeParticipant = async (
  sessionId: string,
  userId: string,
  message: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { data: removed, error } = await supabase.rpc(
      'remove_session_participant',
      { p_session_id: sessionId, p_user_id: userId, p_message: message },
    );

    if (error?.code === PHASE_DENIED_CODE) {
      return err(userFacingError(PHASE_DENIED_MESSAGE));
    }
    // 作成者か自分を外す操作と、確かめたあとに主催者でなくなった人の操作
    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (!isNil(error) || isNil(removed)) {
      return err(
        new Error(error?.message ?? '参加者を外した結果を読めませんでした'),
      );
    }
    if (!removed) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_LEFT));
    }
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションから辞退する（ステータスを WITHDRAWN に更新）
 */
export const withdrawFromSession = async (
  sessionId: string,
  userId: string,
  reason?: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // セッションの存在確認
    const { data: session } = await supabase
      .from('game_sessions')
      .select('game_session_id, session_phase')
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (isNil(session)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.SESSION_NOT_FOUND));
    }

    // 完了済みセッションからは辞退できない
    if (isEndedPhase(session.session_phase)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.CANNOT_WITHDRAW));
    }

    // 参加者かどうか確認
    const { data: participant } = await supabase
      .from('session_participants')
      .select('session_id, participant_status')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (isNil(participant)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NOT_PARTICIPANT));
    }

    // 既に辞退済みの場合
    if (
      participant.participant_status === ParticipantStatuses.WITHDRAWN.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_WITHDRAWN));
    }

    // ステータスを WITHDRAWN に更新し、辞退理由を保存
    const { error: withdrawError } = await supabase
      .from('session_participants')
      .update({
        participant_status: ParticipantStatuses.WITHDRAWN.value,
        withdrawal_reason: reason ?? null,
      })
      .eq('session_id', sessionId)
      .eq('user_id', userId);

    if (withdrawError) {
      logger.error`辞退処理エラー: ${withdrawError.message}`;
      return err(new Error(withdrawError.message));
    }

    logger.info`ユーザー ${userId} がセッション ${sessionId} から辞退`;

    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 参加申請を取り消す
 */
export const cancelApplication = async (
  sessionId: string,
  userId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // 参加申請の存在確認
    const { data: participant } = await supabase
      .from('session_participants')
      .select('participant_status')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (isNil(participant)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NOT_PARTICIPANT));
    }

    // 辞退済みの場合は取り消せない
    if (
      participant.participant_status === ParticipantStatuses.WITHDRAWN.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_WITHDRAWN));
    }

    // 承認済みの場合は取り消せない（辞退を使う）
    if (
      participant.participant_status === ParticipantStatuses.CONFIRMED.value
    ) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.USE_WITHDRAW));
    }

    // 申請中の行だけを削除する（確認のあとに承認された参加は残す）
    const { data: cancelled, error: deleteError } = await supabase
      .from('session_participants')
      .delete()
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('participant_status', ParticipantStatuses.PENDING.value)
      .select('user_id')
      .maybeSingle();

    if (deleteError) {
      logger.error`申請取り消しエラー: ${deleteError.message}`;
      return err(new Error(deleteError.message));
    }
    if (isNil(cancelled)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_PROCESSED));
    }

    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * セッションをキャンセルする
 */
export const cancelSession = async (
  sessionId: string,
  gmUserId: string,
  reason?: string,
): Promise<Result<CancelSessionResult>> => {
  try {
    const supabase = await createDbClient();

    // セッションの存在確認
    const { data: session } = await supabase
      .from('game_sessions')
      .select('game_session_id, session_phase')
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (isNil(session)) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.SESSION_NOT_FOUND));
    }

    // GMかどうか確認
    const isGM = await isSessionManager(sessionId, gmUserId);
    if (!isGM) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }

    // 完了済みはキャンセルできない
    if (session.session_phase === SessionPhases.COMPLETED.value) {
      return err(
        userFacingError(PARTICIPANT_ERROR_MESSAGES.COMPLETED_CANNOT_CANCEL),
      );
    }

    // 既にキャンセル済み
    if (session.session_phase === SessionPhases.CANCELLED.value) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.ALREADY_CANCELLED));
    }

    // キャンセル処理（キャンセル理由を保存）
    const { error: cancelError } = await supabase
      .from('game_sessions')
      .update({
        session_phase: SessionPhases.CANCELLED.value,
        cancel_reason: reason ?? null,
      })
      .eq('game_session_id', sessionId);

    if (cancelError) {
      logger.error`セッションキャンセルエラー: ${cancelError.message}`;
      return err(new Error(cancelError.message));
    }

    return ok({
      gameSessionId: sessionId,
      sessionPhase: SessionPhases.CANCELLED.value,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
