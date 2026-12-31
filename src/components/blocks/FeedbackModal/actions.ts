'use server';

import { revalidatePath } from 'next/cache';

import { EDIT_FAILED_MESSAGE, POST_FAILED_MESSAGE } from './messages';
import { type CreateFeedbackResult, saveFeedback } from './saveFeedback';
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
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { DuplicatePost } from '@/app/(main)/feedback/adapter';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { FeedbackElement, FeedbackFormValues } from './schema';

const logger = getAppLogger(['app', 'feedback']);

/**
 * フィードバックを作成するServer Action
 */
export const createFeedbackAction = async (
  formData: FormData,
  element: FeedbackElement | null,
): Promise<Result<CreateFeedbackResult, SaveFailure | DuplicatePost>> => {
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
 * フィードバックを更新するServer Action
 */
export const updateFeedbackAction = async (
  feedbackId: string,
  input: FeedbackFormValues,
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
  const result = await updateFeedback(feedbackId, viewer.data, {
    category: parsed.data.category,
    title: parsed.data.title,
    description: parsed.data.description,
  });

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
