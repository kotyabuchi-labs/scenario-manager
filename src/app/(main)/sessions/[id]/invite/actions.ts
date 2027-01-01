'use server';

import { intersection } from 'ramda';

import {
  isSessionManager,
  PARTICIPANT_ERROR_MESSAGES,
} from '../../participantAdapter';
import { INVALID_SESSION_ID_MESSAGE } from '../messages';
import { getInvitedUserIds, inviteToSession } from './adapter';
import {
  INVITE_CANDIDATES_FAILED,
  INVITE_FAILED_MESSAGE,
  NO_ONE_INVITED_MESSAGE,
} from './messages';
import { type InviteValues, inviteSchema } from './schema';

import { getFollowing } from '@/app/(main)/users/[id]/follow/adapter';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { type SaveFailure, saveFailureMessage } from '@/lib/saveFailureMessage';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { UserSummary } from '../../memberSearch/actions';

const logger = getAppLogger(['app', 'sessions']);

/** 招待のダイアログを開いたときに並べる、フォロー中の人と、招待済みの利用者の ID */
type InviteCandidateLists = {
  following: UserSummary[];
  invitedUserIds: string[];
};

/**
 * URL を知っている人だけの募集へ、選んだ利用者を招待する（GM・作成者のみ）。招待した人数を返す
 */
export const inviteToSessionAction = async (
  sessionId: string,
  input: InviteValues,
  isResend = false,
): Promise<Result<number, SaveFailure>> => {
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? INVITE_FAILED_MESSAGE,
    });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
    }

    const invited = await inviteToSession(sessionId, parsed.data.userIds);
    if (!invited.success) {
      logger.error`招待を送る処理のエラー: ${invited.error}`;
      return err(toActionFailure(invited.error, INVITE_FAILED_MESSAGE));
    }
    if (invited.data > 0) return ok(invited.data);

    // 送り直しで選んだ人に招待が届いているのは、前に送ったものが済んでいるとき
    const invitedUserIds = isResend ? await getInvitedUserIds(sessionId) : null;
    const resentCount = invitedUserIds?.success
      ? intersection(parsed.data.userIds, invitedUserIds.data).length
      : 0;
    return resentCount > 0
      ? ok(resentCount)
      : err({ message: NO_ONE_INVITED_MESSAGE });
  } catch (e) {
    logger.error`${INVITE_FAILED_MESSAGE}: ${e}`;
    return err({ message: INVITE_FAILED_MESSAGE });
  }
};

/** 招待のダイアログに並べる候補を読む（GM・作成者のみ） */
export const getInviteCandidatesAction = async (
  sessionId: string,
): Promise<Result<InviteCandidateLists, ActionFailure>> => {
  if (!isValidUlid(sessionId)) {
    return err({ message: INVALID_SESSION_ID_MESSAGE });
  }

  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) {
      return err({
        message: saveFailureMessage(INVITE_CANDIDATES_FAILED, viewer.error),
      });
    }

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
    }

    const [following, invitedUserIds] = await Promise.all([
      getFollowing(viewer.data),
      getInvitedUserIds(sessionId),
    ]);
    if (!following.success) throw following.error;
    if (!invitedUserIds.success) throw invitedUserIds.error;
    return ok({
      following: following.data.map(
        ({ userId, userName, nickname, image }) => ({
          user_id: userId,
          user_name: userName,
          nickname,
          image,
        }),
      ),
      invitedUserIds: invitedUserIds.data,
    });
  } catch (e) {
    logger.error`${INVITE_CANDIDATES_FAILED}: ${e}`;
    return err({ message: INVITE_CANDIDATES_FAILED });
  }
};

export type { InviteCandidateLists };
