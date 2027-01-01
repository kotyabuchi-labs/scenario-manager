'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { EDIT_FAILED_MESSAGE, POST_FAILED_MESSAGE } from './messages';
import { findSavedPost, saveFeedback } from './saveFeedback';
import {
  feedbackContextSchema,
  feedbackFormSchema,
  feedbackTextSchema,
} from './schema';

import {
  checkFeedbackRateLimit,
  updateFeedback,
} from '@/app/(main)/feedback/adapter';
import {
  getFeedbackViewer,
  toViewerFailure,
} from '@/app/(main)/feedback/getFeedbackViewer';
import { POST_LIMIT_MESSAGE } from '@/app/(main)/feedback/limits';
import { idTakenError, toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { DuplicatePost } from '@/app/(main)/feedback/adapter';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { FeedbackElement, FeedbackFormValues } from './schema';

const logger = getAppLogger(['app', 'feedback']);

/**
 * フィードバックを作成するServer Action。
 * 応答が届かずに送り直しても増えないよう、ID は画面で採番する。
 */
export const createFeedbackAction = async (
  formData: FormData,
  element: FeedbackElement | null,
  feedbackId: string,
): Promise<Result<void, SaveFailure | DuplicatePost>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getFeedbackViewer();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, POST_FAILED_MESSAGE));
  }

  // 空のファイルや文字列は添付なしとして扱う
  const attachment = formData.get('screenshot');
  const parsed = feedbackFormSchema.safeParse({
    category: formData.get('category'),
    title: formData.get('title'),
    description: formData.get('description'),
    screenshot:
      attachment instanceof File && attachment.size > 0 ? attachment : null,
    element,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    // 要素の情報は利用者が直せる項目ではないので、どこが正しくなくても同じ文言にする
    return err({
      message:
        issue?.path[0] === 'element'
          ? '選んだ要素の情報を送れません'
          : (issue?.message ?? 'バリデーションエラー'),
    });
  }

  // 途切れた1回目で保存できていたら、上限や似た投稿の確認で断る前に、成功として返す。
  // ほかの投稿と ID が重なっているときに、その投稿の画像を上書きしないためにも先に確かめる
  const saved = await findSavedPost(feedbackId, viewer.data.userId);
  if (!saved.success) {
    logger.error`投稿の有無を確認できませんでした: ${saved.error}`;
    return err({ message: POST_FAILED_MESSAGE });
  }
  if (!isNil(saved.data)) {
    if (!saved.data.isOwn)
      return err(toActionFailure(idTakenError(), POST_FAILED_MESSAGE));
    revalidatePath('/feedback', 'layout');
    return ok(undefined);
  }

  // サーバーサイドレート制限チェック（MODERATORは対象外）
  if (!viewer.data.isModerator) {
    const rateLimitResult = await checkFeedbackRateLimit(viewer.data.userId);
    if (!rateLimitResult.success) {
      logger.error`投稿の件数を確認できませんでした: ${rateLimitResult.error}`;
      return err({ message: POST_FAILED_MESSAGE });
    }
    if (rateLimitResult.data.isLimited) {
      return err({ message: POST_LIMIT_MESSAGE });
    }
  }

  const result = await saveFeedback({
    feedbackId,
    userId: viewer.data.userId,
    ...parsed.data,
    ...feedbackContextSchema.parse({
      pageUrl: formData.get('pageUrl'),
      browserInfo: formData.get('browserInfo'),
      appVersion: formData.get('appVersion'),
    }),
  });
  if (result.success) revalidatePath('/feedback', 'layout');
  return result;
};

/**
 * フィードバックを更新するServer Action。
 * 応答が届かずに送り直したとき（isResend）の扱いは updateFeedback を見る。
 */
export const updateFeedbackAction = async (
  feedbackId: string,
  input: FeedbackFormValues,
  isResend: boolean,
): Promise<Result<void, SaveFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err(toViewerFailure(viewer.error, EDIT_FAILED_MESSAGE));
  }

  // Zodバリデーション
  const parsed = feedbackTextSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
    });
  }

  // adapter に委譲（所有者チェック・ステータス制限・TRIAGED→NEW リセットを一元管理）
  const result = await updateFeedback(
    feedbackId,
    viewer.data,
    {
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description,
    },
    isResend,
  );

  if (!result.success) {
    logger.error`フィードバックを更新できませんでした: ${result.error}`;
    return err(toActionFailure(result.error, EDIT_FAILED_MESSAGE));
  }

  revalidatePath('/feedback');
  revalidatePath(`/feedback/${feedbackId}`);
  return ok(undefined);
};

/**
 * ダイアログを開いたときに、投稿の上限に達しているかを確かめる
 */
export const checkRateLimitAction = async (): Promise<
  Result<{ isLimited: boolean; remaining: number }>
> => {
  const viewer = await getFeedbackViewer();
  if (!viewer.success) return err(new Error(viewer.error.message));

  // MODERATORはレート制限対象外
  if (viewer.data.isModerator) {
    return ok({ isLimited: false, remaining: 999 });
  }

  return checkFeedbackRateLimit(viewer.data.userId);
};
