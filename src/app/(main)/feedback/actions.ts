'use server';

import { revalidatePath } from 'next/cache';

import {
  adminSectionSchema,
  deletionReasonSchema,
  feedbackPrioritySchema,
  feedbackStatusSchema,
} from './[id]/schema';
import {
  checkCommentRateLimit,
  createFeedbackComment,
  deleteFeedback,
  deleteFeedbackAsModerator,
  toggleFeedbackVote,
  updateFeedbackStatus,
} from './adapter';
import { getFeedbackViewer, toViewerFailure } from './getFeedbackViewer';
import { COMMENT_LIMIT_MESSAGE } from './limits';
import {
  ADMIN_SAVE_FAILED_MESSAGE,
  COMMENT_FAILED_MESSAGE,
  DELETE_FAILED_MESSAGE,
  DELETE_FAILED_SUMMARY,
  VOTE_FAILED_MESSAGE,
} from './messages';

import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'feedback']);

/**
 * 投票をトグルする
 */
export const toggleVoteAction = async (
  feedbackId: string,
): Promise<Result<{ hasVoted: boolean }, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, VOTE_FAILED_MESSAGE));
  }

  const result = await toggleFeedbackVote(feedbackId, viewer.data);

  if (!result.success) {
    logger.error`投票トグル失敗: ${result.error}`;
    return err(toActionFailure(result.error, VOTE_FAILED_MESSAGE));
  }

  revalidatePath('/feedback');
  revalidatePath(`/feedback/${feedbackId}`);
  return ok({ hasVoted: result.data });
};

/**
 * コメントを作成する
 */
export const createCommentAction = async (
  feedbackId: string,
  content: string,
): Promise<Result<{ commentId: string }, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getFeedbackViewer();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, COMMENT_FAILED_MESSAGE));
  }

  // サーバーサイドバリデーション
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return err({ message: 'コメントを入力してください' });
  }
  if (trimmed.length > 1000) {
    return err({ message: 'コメントは1000文字以内で入力してください' });
  }

  const { userId, isModerator: isOfficial } = viewer.data;

  // レート制限チェック（MODERATORは対象外）
  if (!isOfficial) {
    const rateLimitResult = await checkCommentRateLimit(userId);
    if (!rateLimitResult.success) {
      logger.error`コメントの件数を確認できませんでした: ${rateLimitResult.error}`;
      return err({ message: COMMENT_FAILED_MESSAGE });
    }
    if (rateLimitResult.data.isLimited) {
      return err({ message: COMMENT_LIMIT_MESSAGE });
    }
  }

  const result = await createFeedbackComment(
    feedbackId,
    userId,
    trimmed,
    isOfficial,
  );

  if (!result.success) {
    logger.error`コメント作成失敗: ${result.error}`;
    return err(toActionFailure(result.error, COMMENT_FAILED_MESSAGE));
  }

  revalidatePath(`/feedback/${feedbackId}`);
  return ok({ commentId: result.data.commentId });
};

/**
 * ステータスを更新する（MODERATOR専用）
 */
export const updateStatusAction = async (
  feedbackId: string,
  status: string,
  priority?: string | null,
  adminNote?: string,
): Promise<Result<void, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getFeedbackViewer();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, ADMIN_SAVE_FAILED_MESSAGE));
  }

  if (!viewer.data.isModerator) {
    return err({ message: '管理者権限が必要です' });
  }

  const parsedStatus = feedbackStatusSchema.safeParse(status);
  if (!parsedStatus.success) {
    return err({ message: '無効なステータスです' });
  }

  const parsedPriority = feedbackPrioritySchema.optional().safeParse(priority);
  if (!parsedPriority.success) {
    return err({ message: '無効な優先度です' });
  }

  const parsedNote = adminSectionSchema.shape.adminNote
    .optional()
    .safeParse(adminNote);
  if (!parsedNote.success) {
    return err({ message: '無効な運営メモです' });
  }

  const result = await updateFeedbackStatus(
    feedbackId,
    parsedStatus.data,
    parsedPriority.data,
    parsedNote.data,
  );

  if (!result.success) {
    logger.error`ステータス更新失敗: ${result.error}`;
    return err(toActionFailure(result.error, ADMIN_SAVE_FAILED_MESSAGE));
  }

  revalidatePath('/feedback');
  revalidatePath(`/feedback/${feedbackId}`);
  return ok(undefined);
};

/**
 * フィードバックを削除する（投稿者本人 & ステータス NEW のみ）
 */
export const deleteFeedbackAction = async (
  feedbackId: string,
): Promise<Result<void, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;

  const result = await deleteFeedback(feedbackId, viewer.data);

  if (!result.success) {
    logger.error`フィードバック削除失敗（feedbackId: ${feedbackId}）: ${result.error}`;
    return err(toActionFailure(result.error, DELETE_FAILED_MESSAGE));
  }

  revalidatePath('/feedback');
  return ok(undefined);
};

/**
 * 運営がフィードバックを理由とともに削除する（状態と投稿者を問わない）
 */
export const deleteFeedbackAsModeratorAction = async (
  feedbackId: string,
  reason: string,
): Promise<Result<void, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getFeedbackViewer();
  if (!viewer.success) return viewer;
  if (!viewer.data.isModerator) return err({ message: '管理者権限が必要です' });

  const parsed = deletionReasonSchema.safeParse({ reason });
  if (!parsed.success) return err({ message: '削除の理由が正しくありません' });

  const result = await deleteFeedbackAsModerator(
    feedbackId,
    parsed.data.reason,
  );
  if (!result.success) {
    logger.error`運営によるフィードバック削除失敗（feedbackId: ${feedbackId}）: ${result.error}`;
    return err(toActionFailure(result.error, DELETE_FAILED_SUMMARY));
  }

  revalidatePath('/feedback');
  return ok(undefined);
};
