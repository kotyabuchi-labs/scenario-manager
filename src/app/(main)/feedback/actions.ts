'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  adminSectionSchema,
  feedbackPrioritySchema,
  feedbackStatusSchema,
} from './[id]/schema';
import {
  checkCommentRateLimit,
  createFeedbackComment,
  deleteFeedback,
  toggleFeedbackVote,
  updateFeedbackStatus,
} from './adapter';
import { COMMENT_LIMIT_MESSAGE } from './limits';
import { COMMENT_FAILED_MESSAGE, VOTE_FAILED_MESSAGE } from './messages';

import { Roles } from '@/db/enum';
import { selectCurrentUser } from '@/db/helpers';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { type CurrentUserFailure, getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'feedback']);

/** 認証済みユーザーのアプリ内userId + roleを取得 */
const getAuthUser = async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) return null;

  const { data: user } = await selectCurrentUser(supabase)
    .select('user_id, role')
    .maybeSingle();

  return user;
};

/** ログインや登録で直せる理由はその文言を、障害はその操作の固定の文言を返す */
const toViewerFailure = (
  { reason, message }: CurrentUserFailure,
  fallback: string,
): ActionFailure => ({
  message: reason === 'unavailable' ? fallback : message,
});

/**
 * 投票をトグルする
 */
export const toggleVoteAction = async (
  feedbackId: string,
): Promise<Result<{ hasVoted: boolean }, ActionFailure>> => {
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
): Promise<Result<{ commentId: string }, ActionFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, COMMENT_FAILED_MESSAGE));
  }
  const { data: user, error } = await selectCurrentUser(await createClient())
    .select('role')
    .maybeSingle();
  if (isNil(user)) {
    logger.error`コメントを送る利用者の権限を確認できませんでした: ${error}`;
    return err({ message: COMMENT_FAILED_MESSAGE });
  }

  // サーバーサイドバリデーション
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return err({ message: 'コメントを入力してください' });
  }
  if (trimmed.length > 1000) {
    return err({ message: 'コメントは1000文字以内で入力してください' });
  }

  const isOfficial = user.role === Roles.MODERATOR.value;

  // レート制限チェック（MODERATORは対象外）
  if (!isOfficial) {
    const rateLimitResult = await checkCommentRateLimit(viewer.data);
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
    viewer.data,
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
): Promise<Result<void>> => {
  if (!isValidUlid(feedbackId)) {
    return err(new Error('無効なフィードバックIDです'));
  }

  const user = await getAuthUser();
  if (isNil(user)) {
    return err(new Error('ログインが必要です'));
  }

  if (user.role !== Roles.MODERATOR.value) {
    return err(new Error('管理者権限が必要です'));
  }

  const parsedStatus = feedbackStatusSchema.safeParse(status);
  if (!parsedStatus.success) {
    return err(new Error('無効なステータスです'));
  }

  const parsedPriority = feedbackPrioritySchema.optional().safeParse(priority);
  if (!parsedPriority.success) {
    return err(new Error('無効な優先度です'));
  }

  const parsedNote = adminSectionSchema.shape.adminNote
    .optional()
    .safeParse(adminNote);
  if (!parsedNote.success) {
    return err(new Error('無効な運営メモです'));
  }

  const result = await updateFeedbackStatus(
    feedbackId,
    parsedStatus.data,
    parsedPriority.data,
    parsedNote.data,
  );

  if (!result.success) {
    logger.error`ステータス更新失敗: ${result.error}`;
    return err(result.error);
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
): Promise<Result<void>> => {
  if (!isValidUlid(feedbackId)) {
    return err(new Error('無効なフィードバックIDです'));
  }

  const user = await getAuthUser();
  if (isNil(user)) {
    return err(new Error('ログインが必要です'));
  }

  const result = await deleteFeedback(feedbackId, user.user_id);

  if (!result.success) {
    logger.error`フィードバック削除失敗: ${result.error}`;
    return err(result.error);
  }

  revalidatePath('/feedback');
  return ok(undefined);
};
