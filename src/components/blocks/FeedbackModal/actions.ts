'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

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
import { POSTS_PER_DAY } from '@/app/(main)/feedback/limits';
import { Roles } from '@/db/enum';
import { selectCurrentUser } from '@/db/helpers';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { FeedbackElement, FeedbackFormValues } from './schema';

const logger = getAppLogger(['app', 'feedback']);

/**
 * フィードバックを作成するServer Action
 */
export const createFeedbackAction = async (
  formData: FormData,
  element: FeedbackElement | null,
): Promise<Result<CreateFeedbackResult, ActionFailure>> => {
  // 認証確認
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return err({ message: 'ログインが必要です' });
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

  // ユーザーIDとロールを取得
  const { data: user } = await selectCurrentUser(supabase)
    .select('user_id, role')
    .maybeSingle();

  if (isNil(user)) {
    return err({ message: 'ユーザーが見つかりません' });
  }

  // サーバーサイドレート制限チェック（MODERATORは対象外）
  if (user.role !== Roles.MODERATOR.value) {
    const rateLimitResult = await checkFeedbackRateLimit(user.user_id);
    if (!rateLimitResult.success) {
      logger.error`投稿の件数を確認できませんでした: ${rateLimitResult.error}`;
      return err({ message: POST_FAILED_MESSAGE });
    }
    if (rateLimitResult.data.isLimited) {
      return err({
        message: `1日のフィードバック投稿上限（${POSTS_PER_DAY}件）に達しました。明日またお試しください。`,
      });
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
): Promise<Result<void, ActionFailure>> => {
  if (!isValidUlid(feedbackId)) {
    return err({ message: '無効なフィードバックIDです' });
  }

  // 認証確認
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return err({ message: 'ログインが必要です' });
  }

  // Zodバリデーション
  const parsed = feedbackTextSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
    });
  }

  // ユーザーIDを取得
  const { data: user } = await selectCurrentUser(supabase)
    .select('user_id')
    .maybeSingle();

  if (isNil(user)) {
    return err({ message: 'ユーザーが見つかりません' });
  }

  // adapter に委譲（所有者チェック・ステータス制限・TRIAGED→NEW リセットを一元管理）
  const result = await updateFeedback(feedbackId, user.user_id, {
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
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return err(new Error('ログインが必要です'));
  }

  const { data: user } = await selectCurrentUser(supabase)
    .select('user_id, role')
    .maybeSingle();

  if (isNil(user)) {
    return err(new Error('ユーザーが見つかりません'));
  }

  // MODERATORはレート制限対象外
  if (user.role === Roles.MODERATOR.value) {
    return ok({ isLimited: false, remaining: 999 });
  }

  return checkFeedbackRateLimit(user.user_id);
};
