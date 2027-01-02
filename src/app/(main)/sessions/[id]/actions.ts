'use server';

import { isNil } from 'ramda';

import { sessionRecapSchema } from '../history/[id]/schema';
import {
  addParticipant,
  applyToSession,
  cancelApplication,
  cancelSession,
  isSessionManager,
  PARTICIPANT_ERROR_MESSAGES,
  removeParticipant,
  withdrawFromSession,
} from '../participantAdapter';
import { isParticipationInState, isSessionInState } from '../resentState';
import { PHASE_DENIED_MESSAGE } from '../sessionPhase';
import {
  completeSession,
  deleteSessionLink,
  getSessionPhase,
  isCompletedWithRecap,
  isRescheduledWith,
  requestCharacterSheets,
  rescheduleSession,
  savePlayerSlots,
  toBasicInfoColumns,
  updateCharacterSheetUrl,
  updateSessionBasicInfo,
  updateSessionMemo,
  updateSessionPhase,
  upsertSessionLink,
} from './adapter';
import {
  createChannels,
  getChannelGuilds,
  getChannelProgress,
  getMissingMembers,
} from './channelCreationAdapter';
import { requestChannelDeletion } from './channelDeletionAdapter';
import { updateSessionChannelTemplate } from './channelTemplateAdapter';
import {
  ADD_PARTICIPANT_FAILED_MESSAGE,
  APPLICATION_FAILED_MESSAGE,
  BASIC_INFO_FAILED_MESSAGE,
  BOT_PERMISSIONS_FAILED_MESSAGE,
  CHANNEL_GUILDS_FAILED_MESSAGE,
  CHANNEL_TEMPLATE_FAILED_MESSAGE,
  CHANNELS_NOT_CREATED_MESSAGE,
  CHANNELS_NOT_DELETED_MESSAGE,
  CHARACTER_SHEET_FAILED_MESSAGE,
  INVALID_SESSION_ID_MESSAGE,
  MEMO_FAILED_MESSAGE,
  PLAYER_SLOTS_FAILED_MESSAGE,
  REMOVE_PARTICIPANT_FAILED_MESSAGE,
  RESCHEDULE_FAILED_MESSAGE,
} from './messages';
import {
  addParticipantSchema,
  CHARACTER_SHEET_REQUEST_FAILED_MESSAGE,
  cancelApplicationSchema,
  cancelSessionSchema,
  characterSheetSchema,
  participationRequestSchema,
  playerSlotsSchema,
  removeParticipantSchema,
  rescheduleSchema,
  sessionBasicInfoSchema,
  sessionLinkSchema,
  sessionMemoSchema,
  withdrawSchema,
} from './schema';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { ParticipantStatuses, SessionPhases } from '@/db/enum';
import {
  type ActionFailure,
  isUserFacingError,
  toActionFailure,
  userFacingError,
} from '@/lib/actionFailure';
import { channelTemplateIdSchema } from '@/lib/channelTemplates/presets';
import { getCurrentUserId } from '@/lib/currentUser';
import { checkBotPermissions, startChannelDeletion } from '@/lib/discordBot';
import { getAppLogger } from '@/lib/logger';
import { type SaveFailure, saveFailureMessage } from '@/lib/saveFailureMessage';
import { createDbClient } from '@/lib/supabase/server';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { BotPermissionCheck } from '@/workers/discord-bot/channels/types';
import type { SessionRecapValues } from '../history/[id]/schema';
import type {
  ChannelCreationFailure,
  ChannelGuilds,
  ChannelProgress,
  MissingMemberNames,
} from '../interface';
import type {
  AddParticipantValues,
  CancelApplicationValues,
  CancelSessionValues,
  CharacterSheetRequestStatus,
  ParticipationRequestValues,
  PlayerSlotsValues,
  RemoveParticipantValues,
  RescheduleValues,
  SessionBasicInfoValues,
  SessionLinkValues,
  WithdrawValues,
} from './schema';

const logger = getAppLogger(['app', 'sessions']);

// 各操作の isResend は、応答が届かずに画面が送り直したときに true になる。
// 断られても、前に送ったものが済んで目的の状態になっていれば成功とする

type SessionPhaseValue = Database['public']['Enums']['session_phase'];

/**
 * フェーズ遷移の許可マップ
 * 注意: ADJUSTING は schedule_phase の値だが、セッションフロー上の遷移先として使用している
 */
const VALID_TRANSITIONS: Partial<
  Record<SessionPhaseValue | 'ADJUSTING', (SessionPhaseValue | 'ADJUSTING')[]>
> = {
  RECRUITING: ['ADJUSTING', 'PREPARATION', 'CANCELLED'],
  ADJUSTING: ['PREPARATION', 'CANCELLED'],
  PREPARATION: ['RECRUITING', 'IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
};

/**
 * フェーズ遷移が有効かどうかを確認する
 */
const validatePhaseTransition = (current: string, next: string): boolean => {
  const allowed = VALID_TRANSITIONS[current as SessionPhaseValue | 'ADJUSTING'];
  if (!allowed) return false;
  return allowed.includes(next as SessionPhaseValue | 'ADJUSTING');
};

/**
 * 管理者が公開範囲を含むセッションの基本情報を更新する（楽観的ロック付き）
 */
export const updateBasicInfoAction = async (
  sessionId: string,
  expectedUpdatedAt: string,
  data: SessionBasicInfoValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const parsed = sessionBasicInfoSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    // scenarioId が変更された場合のみフェーズガードを実行
    const dbClient = await createDbClient();
    const { data: currentSession, error: fetchError } = await dbClient
      .from('game_sessions')
      .select('scenario_id')
      .eq('game_session_id', sessionId)
      .maybeSingle();

    if (fetchError) {
      logger.error`セッション取得エラー: ${fetchError.message}`;
      return err({ message: BASIC_INFO_FAILED_MESSAGE });
    }

    if (isNil(currentSession)) {
      return err({ message: 'セッションが見つかりません' });
    }

    const scenarioChanged =
      currentSession.scenario_id !== parsed.data.scenarioId;
    if (scenarioChanged) {
      const phaseResult = await getSessionPhase(sessionId);
      if (!phaseResult.success) {
        return err(
          toActionFailure(phaseResult.error, BASIC_INFO_FAILED_MESSAGE),
        );
      }

      const allowedPhases: readonly string[] = ['RECRUITING', 'PREPARATION'];
      if (!allowedPhases.includes(phaseResult.data)) {
        return err({ message: 'このフェーズではシナリオを変更できません' });
      }
    }

    const result = await updateSessionBasicInfo(
      sessionId,
      parsed.data,
      expectedUpdatedAt,
    );
    if (
      !result.success &&
      !(
        isResend &&
        (await isSessionInState(sessionId, toBasicInfoColumns(parsed.data)))
      )
    ) {
      logger.error`基本情報更新エラー: ${result.error}`;
      return err(toActionFailure(result.error, BASIC_INFO_FAILED_MESSAGE));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${BASIC_INFO_FAILED_MESSAGE}: ${e}`;
    return err({ message: BASIC_INFO_FAILED_MESSAGE });
  }
};

/**
 * セッションメモを更新する
 */
export const updateMemoAction = async (
  sessionId: string,
  memo: string,
): Promise<Result<void, SaveFailure>> => {
  try {
    // 認可チェック
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    // Zodバリデーション
    const parsed = sessionMemoSchema.safeParse({ memo });
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    // メモ更新
    const result = await updateSessionMemo(sessionId, parsed.data.memo);
    if (!result.success) {
      logger.error`セッションメモ更新エラー: ${result.error}`;
      return err(toActionFailure(result.error, MEMO_FAILED_MESSAGE));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${MEMO_FAILED_MESSAGE}: ${e}`;
    return err({ message: MEMO_FAILED_MESSAGE });
  }
};

/**
 * セッションリンクを追加または更新する。追加するときは、画面で決めた ID を newLinkId で受け取る
 */
export const upsertLinkAction = async (
  sessionId: string,
  formData: SessionLinkValues,
  newLinkId: string | null,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = 'リンクを保存できませんでした';
  try {
    // 認可チェック
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    // Zodバリデーション
    const parsed = sessionLinkSchema.safeParse(formData);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    if (!isNil(newLinkId) && !isValidUlid(newLinkId)) {
      return err({ message: failureMessage });
    }
    const result = await upsertSessionLink(sessionId, parsed.data, newLinkId);
    if (!result.success) {
      logger.error`セッションリンクupsertエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * セッションリンクを削除する
 */
export const deleteLinkAction = async (
  linkId: string,
  sessionId: string,
): Promise<Result<void, ActionFailure>> => {
  const failureMessage = 'リンクを削除できませんでした';
  try {
    // 認可チェック（sessionIdで検証）
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    // リンク削除
    const result = await deleteSessionLink(sessionId, linkId);
    if (!result.success) {
      logger.error`セッションリンク削除エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * キャラクターシートURLを更新する（本人のみ）
 */
export const updateCharacterSheetAction = async (
  sessionId: string,
  url: string,
): Promise<Result<void, SaveFailure>> => {
  try {
    // 認可チェック（セッション参加者本人のみ）
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    // セッション参加者かどうか確認（申請中と辞退済みを除外）
    const dbClient = await createDbClient();
    const { data: participant } = await dbClient
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
      .maybeSingle();

    if (isNil(participant)) {
      return err({ message: 'このセッションに参加していません' });
    }

    // Zodバリデーション
    const parsed = characterSheetSchema.safeParse({ url });
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    // キャラクターシートURL更新
    const result = await updateCharacterSheetUrl(
      sessionId,
      userId,
      parsed.data.url,
    );
    if (!result.success) {
      logger.error`キャラクターシートURL更新エラー: ${result.error}`;
      return err(toActionFailure(result.error, CHARACTER_SHEET_FAILED_MESSAGE));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${CHARACTER_SHEET_FAILED_MESSAGE}: ${e}`;
    return err({ message: CHARACTER_SHEET_FAILED_MESSAGE });
  }
};

/**
 * キャラシが未登録の確定したプレイヤーに、登録を依頼する通知を送る（GM・作成者のみ）。
 * 今日はもう送った・促す相手がいないときは、送らずにその結果を返す
 */
export const requestCharacterSheetsAction = async (
  sessionId: string,
  isResend = false,
): Promise<Result<{ status: CharacterSheetRequestStatus }, SaveFailure>> => {
  if (!isValidUlid(sessionId)) {
    return err({
      message: `${CHARACTER_SHEET_REQUEST_FAILED_MESSAGE}。${INVALID_SESSION_ID_MESSAGE}`,
    });
  }
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) {
      return err({
        ...viewer.error,
        message: saveFailureMessage(
          CHARACTER_SHEET_REQUEST_FAILED_MESSAGE,
          viewer.error,
        ),
      });
    }
    const userId = viewer.data;

    // 権限は RPC も確かめる。ここでも確かめるのは、拒否を画面に出す日本語の文言で返すため
    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({
        message: `${CHARACTER_SHEET_REQUEST_FAILED_MESSAGE}。この操作を行う権限がありません`,
      });
    }

    const result = await requestCharacterSheets(sessionId);
    if (!result.success) {
      logger.error`キャラシの依頼エラー: ${result.error}`;
      return err(
        toActionFailure(result.error, CHARACTER_SHEET_REQUEST_FAILED_MESSAGE),
      );
    }
    // 送り直しで「今日はもう送った」となるのは、前に送ったものが済んでいるとき
    const isSentBefore = isResend && result.data === 'ALREADY_REQUESTED_TODAY';
    return ok({ status: isSentBefore ? 'SENT' : result.data });
  } catch (e) {
    logger.error`${CHARACTER_SHEET_REQUEST_FAILED_MESSAGE}: ${e}`;
    return err({ message: CHARACTER_SHEET_REQUEST_FAILED_MESSAGE });
  }
};

/**
 * セッション参加を申請する
 */
export const applyToSessionAction = async (
  sessionId: string,
  data: ParticipationRequestValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  try {
    // 認証チェック
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    // Zodバリデーション
    const parsed = participationRequestSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    // 参加申請
    const result = await applyToSession(sessionId, userId, {
      participantType: parsed.data.participantType,
      applicationMessage: parsed.data.applicationMessage,
    });
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          userId,
          // 送り直しの前に承認されていても、申請は済んでいる
          (participation) =>
            participation?.participant_type === parsed.data.participantType &&
            (participation.participant_status ===
              ParticipantStatuses.PENDING.value ||
              participation.participant_status ===
                ParticipantStatuses.CONFIRMED.value),
        ))
      )
    ) {
      logger.error`参加申請エラー: ${result.error}`;
      return err(toActionFailure(result.error, APPLICATION_FAILED_MESSAGE));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${APPLICATION_FAILED_MESSAGE}: ${e}`;
    return err({ message: APPLICATION_FAILED_MESSAGE });
  }
};

/**
 * セッションから辞退する
 */
export const withdrawFromSessionAction = async (
  sessionId: string,
  data: WithdrawValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = '辞退できませんでした';
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const parsed = withdrawSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    const result = await withdrawFromSession(
      sessionId,
      userId,
      parsed.data.reason,
    );
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          userId,
          (participation) =>
            participation?.participant_status ===
            ParticipantStatuses.WITHDRAWN.value,
        ))
      )
    ) {
      logger.error`辞退処理エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 参加していない利用者を、確定した参加者として加える（GM・作成者のみ）
 */
export const addParticipantAction = async (
  sessionId: string,
  input: AddParticipantValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = ADD_PARTICIPANT_FAILED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = addParticipantSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: parsed.error.issues[0]?.message ?? failureMessage });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
    }

    const result = await addParticipant(
      sessionId,
      parsed.data.userId,
      parsed.data.participantType,
    );
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          parsed.data.userId,
          (participation) =>
            participation?.participant_status ===
              ParticipantStatuses.CONFIRMED.value &&
            participation.participant_type === parsed.data.participantType,
        ))
      )
    ) {
      logger.error`参加者を加える処理のエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 確定した参加者を外す（GM・作成者のみ）
 */
export const removeParticipantAction = async (
  sessionId: string,
  participantUserId: string,
  input: RemoveParticipantValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = REMOVE_PARTICIPANT_FAILED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  if (!isValidUlid(participantUserId)) {
    return err({ message: '無効な利用者IDです' });
  }
  const parsed = removeParticipantSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: parsed.error.issues[0]?.message ?? failureMessage });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
    }

    const result = await removeParticipant(
      sessionId,
      participantUserId,
      parsed.data.message,
    );
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          participantUserId,
          (participation) =>
            participation?.participant_status !==
            ParticipantStatuses.CONFIRMED.value,
        ))
      )
    ) {
      logger.error`参加者を外す処理のエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * プレイヤーの PC 番号を、全員分まとめて保存する（進行役のみ。進行役かは DB の関数が確かめる）
 */
export const savePlayerSlotsAction = async (
  sessionId: string,
  input: PlayerSlotsValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = PLAYER_SLOTS_FAILED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = playerSlotsSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: parsed.error.issues[0]?.message ?? failureMessage });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const result = await savePlayerSlots(sessionId, parsed.data, isResend);
    if (!result.success) {
      logger.error`PC番号の保存のエラー: ${result.error}`;
      // 開いているあいだに変わっていたので、いまの番号と参加者を画面に届ける
      if (isUserFacingError(result.error)) revalidateSession(sessionId);
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * Discord のチャンネルの構成を選び直す（主催者のみ。主催者かは DB の関数が確かめる）
 */
export const updateSessionChannelTemplateAction = async (
  sessionId: string,
  templateId: string,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = CHANNEL_TEMPLATE_FAILED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = channelTemplateIdSchema.safeParse(templateId);
  if (!parsed.success) return err({ message: failureMessage });

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const result = await updateSessionChannelTemplate(sessionId, parsed.data);
    if (!result.success) {
      logger.error`チャンネル構成の変更のエラー: ${result.error}`;
      // 開いているあいだに変わっていたので、いまの構成を画面に届ける
      if (isUserFacingError(result.error)) revalidateSession(sessionId);
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * Discord のチャンネルの削除を始める（主催者のみ。主催者かは DB の関数が確かめる）
 */
export const requestChannelDeletionAction = async (
  sessionId: string,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = CHANNELS_NOT_DELETED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const result = await requestChannelDeletion(sessionId);
    if (!result.success) {
      // 開いているあいだに主催者でなくなったので、いまの状態を画面に届ける
      if (isUserFacingError(result.error)) revalidateSession(sessionId);
      return err(toActionFailure(result.error, failureMessage));
    }
    await startChannelDeletion(sessionId);

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`チャンネルの削除のエラー: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * チャンネルの作成・削除が、いまどこまで進んでいるか。
 * 主催者でなくなっていたら none を返し、画面に取り直させる
 */
export const getChannelProgressAction = async (
  sessionId: string,
): Promise<Result<ChannelProgress>> => {
  if (!isValidUlid(sessionId)) {
    return err(new Error(INVALID_SESSION_ID_MESSAGE));
  }
  return getChannelProgress(sessionId);
};

/**
 * チャンネルの作成を頼める人（ログインしている主催者）の ID。
 * Bot は主催者かを確かめずに答えるものがあるので、Bot を呼ぶ前に必ず通す
 */
const findChannelCreator = async (
  sessionId: string,
): Promise<Result<string, SaveFailure>> => {
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  return (await isSessionManager(sessionId, viewer.data))
    ? ok(viewer.data)
    : err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
};

/**
 * チャンネルの作成先の候補（主催者のみ）。本人が参加しているサーバーだけを返す
 */
export const listChannelGuildsAction = async (
  sessionId: string,
): Promise<Result<ChannelGuilds, SaveFailure>> => {
  try {
    const creator = await findChannelCreator(sessionId);
    if (!creator.success) return err(creator.error);
    const result = await getChannelGuilds(creator.data);
    return result.success
      ? ok(result.data)
      : err(toActionFailure(result.error, CHANNEL_GUILDS_FAILED_MESSAGE));
  } catch (e) {
    logger.error`作成先のサーバーの取得エラー（sessionId: ${sessionId}）: ${e}`;
    return err({ message: CHANNEL_GUILDS_FAILED_MESSAGE });
  }
};

/**
 * 選んだサーバーで、チャンネルの作成に必要な Bot の権限が足りているか（主催者のみ）。
 * 本人がそのサーバーに作れるかは Bot が確かめ、作れなければサーバーの様子を返さない
 */
export const checkBotPermissionsAction = async (
  sessionId: string,
  guildId: string,
): Promise<Result<BotPermissionCheck, SaveFailure>> => {
  try {
    const creator = await findChannelCreator(sessionId);
    if (!creator.success) return err(creator.error);
    const result = await checkBotPermissions(creator.data, guildId);
    return result.success
      ? ok(result.data)
      : err({ message: BOT_PERMISSIONS_FAILED_MESSAGE });
  } catch (e) {
    logger.error`Bot の権限の確認エラー（sessionId: ${sessionId}）: ${e}`;
    return err({ message: BOT_PERMISSIONS_FAILED_MESSAGE });
  }
};

/**
 * 選んだサーバーのチャンネルに、まだ入れない参加者と主催者の名前（主催者のみ）。
 * 本人がそのサーバーに作れるかは Bot が確かめ、作れなければ誰が参加しているかを返さない
 */
export const findMissingMembersAction = async (
  sessionId: string,
  guildId: string,
): Promise<Result<MissingMemberNames, SaveFailure>> => {
  try {
    const creator = await findChannelCreator(sessionId);
    if (!creator.success) return err(creator.error);
    const result = await getMissingMembers(creator.data, sessionId, guildId);
    return result.success
      ? ok(result.data)
      : err(toActionFailure(result.error, CHANNELS_NOT_CREATED_MESSAGE));
  } catch (e) {
    logger.error`入れない人の確認エラー（sessionId: ${sessionId}）: ${e}`;
    return err({ message: CHANNELS_NOT_CREATED_MESSAGE });
  }
};

/**
 * セッションに選ばれている構成で Discord のチャンネルを作り、作り終わるまで待つ（主催者のみ）。
 * 本人がそのサーバーに作れるかは Bot が確かめる
 */
export const createSessionChannelsAction = async (
  sessionId: string,
  guildId: string,
): Promise<Result<void, ChannelCreationFailure>> => {
  try {
    const creator = await findChannelCreator(sessionId);
    if (!creator.success) return err(creator.error);
    const result = await createChannels(creator.data, sessionId, guildId);
    if (result.success) revalidateSession(sessionId);
    return result;
  } catch (e) {
    logger.error`チャンネルの作成エラー（sessionId: ${sessionId}）: ${e}`;
    return err({ message: CHANNELS_NOT_CREATED_MESSAGE });
  }
};

/**
 * 確定した日程を取り消し、参加者にスケジュールの見直しを頼む
 */
export const rescheduleSessionAction = async (
  sessionId: string,
  input: RescheduleValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = RESCHEDULE_FAILED_MESSAGE;
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: parsed.error.issues[0]?.message ?? failureMessage });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
    }

    const result = await rescheduleSession(sessionId, parsed.data);
    if (
      !result.success &&
      !(
        isResend &&
        (await isRescheduledWith(sessionId, parsed.data.keptTimeBlockIds))
      )
    ) {
      logger.error`日程の再調整のエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 参加申請を取り消す
 */
export const cancelApplicationAction = async (
  sessionId: string,
  _data: CancelApplicationValues,
  isResend = false,
): Promise<Result<void, ActionFailure>> => {
  const failureMessage = '参加申請を取り消せませんでした';
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const parsed = cancelApplicationSchema.safeParse(_data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    const result = await cancelApplication(sessionId, userId);
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(sessionId, userId, (participation) =>
          isNil(participation),
        ))
      )
    ) {
      logger.error`申請取り消しエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * セッションをキャンセルする（GM用）
 */
export const cancelSessionAction = async (
  sessionId: string,
  data: CancelSessionValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = 'セッションを取り消せませんでした';
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const parsed = cancelSessionSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    const result = await cancelSession(sessionId, userId, parsed.data.reason);
    if (
      !result.success &&
      !(
        isResend &&
        (await isSessionInState(sessionId, {
          session_phase: SessionPhases.CANCELLED.value,
        }))
      )
    ) {
      logger.error`セッションキャンセルエラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 結果と振り返りとともに、セッションを完了する（楽観的ロック付き）
 */
export const completeSessionAction = async (
  sessionId: string,
  expectedUpdatedAt: string,
  recap: SessionRecapValues,
  isResend = false,
): Promise<Result<void, SaveFailure>> => {
  const failureMessage = 'セッションを完了にできませんでした';
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const parsed = sessionRecapSchema.safeParse(recap);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    // 現在のフェーズを取得して遷移チェック
    const phaseResult = await getSessionPhase(sessionId);
    if (!phaseResult.success) {
      return err(toActionFailure(phaseResult.error, failureMessage));
    }

    // セッション完了（adapter経由）
    const result = validatePhaseTransition(phaseResult.data, 'COMPLETED')
      ? await completeSession(sessionId, expectedUpdatedAt, parsed.data)
      : err(userFacingError(PHASE_DENIED_MESSAGE));
    if (
      !result.success &&
      !(isResend && (await isCompletedWithRecap(sessionId, parsed.data)))
    ) {
      logger.error`セッション完了処理エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * セッションフェーズを更新する（楽観的ロック付き）
 */
export const updateSessionPhaseAction = async (
  sessionId: string,
  phase: Database['public']['Enums']['session_phase'],
  expectedUpdatedAt: string,
  isResend = false,
): Promise<Result<void, ActionFailure>> => {
  const failureMessage = 'セッションの状態を変更できませんでした';
  try {
    // 認証チェック
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    // 認可チェック
    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    // フェーズ値のバリデーション
    const validPhases = [
      'RECRUITING',
      'PREPARATION',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
    ] as const;
    if (!validPhases.includes(phase as (typeof validPhases)[number])) {
      return err({ message: '無効なフェーズ値です' });
    }

    // 現在のフェーズを取得して遷移チェック
    const phaseResult = await getSessionPhase(sessionId);
    if (!phaseResult.success) {
      return err(toActionFailure(phaseResult.error, failureMessage));
    }

    // 楽観的ロックによるフェーズ更新（adapter経由）
    const result = validatePhaseTransition(phaseResult.data, phase)
      ? await updateSessionPhase(sessionId, phase, expectedUpdatedAt)
      : err(userFacingError(PHASE_DENIED_MESSAGE));
    if (
      !result.success &&
      !(
        isResend &&
        (await isSessionInState(sessionId, { session_phase: phase }))
      )
    ) {
      logger.error`セッションフェーズ更新エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};
