'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  approveApplication,
  isSessionManager,
  PARTICIPANT_ERROR_MESSAGES,
  rejectApplication,
  rejectPendingApplications,
} from '../../participantAdapter';
import { isParticipationInState } from '../../resentState';
import { INVALID_SESSION_ID_MESSAGE } from '../messages';
import { bulkRejectSchema } from './schema';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { ParticipantStatuses } from '@/db/enum';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { Enums } from '@/db/types';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { BulkRejectValues } from './schema';

const logger = getAppLogger(['app', 'sessions']);

// 各操作の isResend は、応答が届かずに画面が送り直したときに true になる。
// 断られても、前に送ったものが済んで目的の状態になっていれば成功とする

/**
 * 参加申請を承認する（GM/作成者のみ）
 */
export const approveApplicationAction = async (
  sessionId: string,
  applicantUserId: string,
  participantType: Enums<'participant_type'>,
  isResend = false,
): Promise<Result<void, ActionFailure>> => {
  const failureMessage = '参加申請を承認できませんでした';
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  if (!isValidUlid(applicantUserId)) {
    return err({ message: '無効な利用者IDです' });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const result = await approveApplication(
      sessionId,
      applicantUserId,
      participantType,
      userId,
    );
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          applicantUserId,
          (participation) =>
            participation?.participant_status ===
              ParticipantStatuses.CONFIRMED.value &&
            participation.participant_type === participantType,
        ))
      )
    ) {
      logger.error`参加申請承認エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidatePath(`/sessions/${sessionId}/applications`);
    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 参加申請を拒否する（GM/作成者のみ）
 */
export const rejectApplicationAction = async (
  sessionId: string,
  applicantUserId: string,
  isResend = false,
): Promise<Result<void, ActionFailure>> => {
  const failureMessage = '参加申請を拒否できませんでした';
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  if (!isValidUlid(applicantUserId)) {
    return err({ message: '無効な利用者IDです' });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const result = await rejectApplication(sessionId, applicantUserId, userId);
    if (
      !result.success &&
      !(
        isResend &&
        (await isParticipationInState(
          sessionId,
          applicantUserId,
          (participation) => isNil(participation),
        ))
      )
    ) {
      logger.error`参加申請拒否エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidatePath(`/sessions/${sessionId}/applications`);
    revalidateSession(sessionId);
    return ok(undefined);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};

/**
 * 承認待ちの申請をすべて拒否し、断った件数を返す（GM/作成者のみ）。
 * 送り直しで、前に送ったものが済んでいたときは 0 を返す
 */
export const rejectAllApplicationsAction = async (
  sessionId: string,
  input: BulkRejectValues,
  isResend = false,
): Promise<Result<number, SaveFailure>> => {
  const failureMessage = '承認待ちの申請を拒否できませんでした';
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = bulkRejectSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: parsed.error.issues[0]?.message ?? failureMessage });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const result = await rejectPendingApplications(
      sessionId,
      parsed.data.reason,
    );
    if (!result.success) {
      logger.error`参加申請の一括拒否エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }
    // 送り直しで残りが無いのは、前に送ったものが済んでいるとき
    if (result.data === 0 && !isResend) {
      return err({
        message: PARTICIPANT_ERROR_MESSAGES.NO_PENDING_APPLICATIONS,
      });
    }

    revalidatePath(`/sessions/${sessionId}/applications`);
    revalidateSession(sessionId);
    return ok(result.data);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};
