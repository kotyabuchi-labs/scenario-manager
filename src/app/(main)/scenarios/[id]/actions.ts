'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  createReview,
  createVideo,
  deleteReview,
  deleteVideo,
  setFavorite,
  setPlayed,
  updateReview,
} from './adapter';
import {
  FAVORITE_ERROR_MESSAGE,
  PLAYED_ERROR_MESSAGE,
  REVIEW_ALREADY_POSTED_MESSAGE,
  REVIEW_DELETE_ERROR_MESSAGE,
  REVIEW_SAVE_ERROR_MESSAGE,
  VIDEO_ALREADY_REGISTERED_MESSAGE,
  VIDEO_DELETE_ERROR_MESSAGE,
  VIDEO_SAVE_ERROR_MESSAGE,
} from './messages';
import { reviewFormSchema, videoFormSchema } from './schema';

import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ReviewFormInput, VideoFormInput } from './schema';

const logger = getAppLogger(['app', 'scenarios']);

/**
 * 操作時点の認証情報で、指定されたお気に入り状態を保存する。
 */
export const setFavoriteForCurrentUserAction = async (
  scenarioId: string,
  isFavorite: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await setFavorite(scenarioId, viewer.data, isFavorite);
  if (!result.success) {
    logger.error`お気に入りを保存できませんでした: ${result.error}`;
    return err({ message: FAVORITE_ERROR_MESSAGE });
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  revalidatePath('/home');
  return ok(undefined);
};

/**
 * 操作時点の認証情報で、指定されたプレイ済み状態を保存する。
 */
export const setPlayedForCurrentUserAction = async (
  scenarioId: string,
  isPlayed: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await setPlayed(scenarioId, viewer.data, isPlayed);
  if (!result.success) {
    logger.error`プレイ済みを保存できませんでした: ${result.error}`;
    return err({ message: PLAYED_ERROR_MESSAGE });
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  return ok(undefined);
};

type ReviewTarget = {
  scenarioId: string;
  userReviewId: string;
};

type NewReviewTarget = ReviewTarget & {
  /** 遊んだセッション。結び付けられるかは DB が確かめる */
  sessionId?: string | undefined;
};

/** シナリオの詳細・書いた人のページ・過去のセッションに出ているレビューを読み直す。 */
const revalidateReviewPages = (scenarioId: string) => {
  revalidatePath(`/scenarios/${scenarioId}`);
  revalidatePath('/(main)/users/[id]', 'page');
  revalidatePath('/(main)/sessions/history/[id]', 'page');
};

/** 評価の範囲と文字数を確かめる。画面の検証を通らない入力は、直せる理由を返す。 */
const parseReview = (input: ReviewFormInput) => {
  const parsed = reviewFormSchema.safeParse(input);
  return parsed.success
    ? ok(parsed.data)
    : err({
        message: parsed.error.issues[0]?.message ?? REVIEW_SAVE_ERROR_MESSAGE,
      });
};

/**
 * 操作した利用者のレビューを投稿する。
 * ID は、保存を待たずに表示したレビューと同じものにするため、画面で採番する。
 */
export const createReviewAction = async (
  { scenarioId, userReviewId, sessionId }: NewReviewTarget,
  input: ReviewFormInput,
  isPlayedMarked: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  // 形の違う ID が入ると、そのレビューより後ろの「もっと見る」が読めなくなる
  if (!isValidUlid(userReviewId)) {
    return err({ message: REVIEW_SAVE_ERROR_MESSAGE });
  }
  const review = parseReview(input);
  if (!review.success) return review;

  const result = await createReview({
    ...review.data,
    userId: viewer.data,
    scenarioId,
    userReviewId,
    sessionId,
    isPlayedMarked,
  });
  if (!result.success) {
    const failure = toActionFailure(result.error, REVIEW_SAVE_ERROR_MESSAGE);
    if (failure.message === REVIEW_ALREADY_POSTED_MESSAGE) {
      // 結果の分からなかった前の投稿が済んでいれば、読み直した一覧に出る
      revalidateReviewPages(scenarioId);
      return err(failure);
    }
    logger.error`レビューを投稿できませんでした: ${result.error}`;
    return err(failure);
  }

  revalidateReviewPages(scenarioId);
  return ok(undefined);
};

/** 操作した利用者が投稿したレビューの内容を置き換える。 */
export const updateReviewAction = async (
  { scenarioId, userReviewId }: ReviewTarget,
  input: ReviewFormInput,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const review = parseReview(input);
  if (!review.success) return review;

  const result = await updateReview(userReviewId, review.data, viewer.data);
  if (!result.success || isNil(result.data)) {
    logger.error`レビューを編集できませんでした（userReviewId: ${userReviewId}）: ${result.success ? '対象のレビューがありません' : result.error}`;
    return err({ message: REVIEW_SAVE_ERROR_MESSAGE });
  }

  revalidateReviewPages(scenarioId);
  return ok(undefined);
};

/**
 * 操作した利用者が投稿したレビューを削除する。
 * 応答が届かずに送り直したとき（isResend）は、もう無ければ前の削除が済んでいるので成功とする。
 */
export const deleteReviewAction = async (
  { scenarioId, userReviewId }: ReviewTarget,
  isResend: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);

  const result = await deleteReview(userReviewId, viewer.data);
  if (!result.success || !(result.data || isResend)) {
    logger.error`レビューを削除できませんでした（userReviewId: ${userReviewId}）: ${result.success ? '対象のレビューがありません' : result.error}`;
    // 別の画面で削除済みなら、読み直した一覧から消える
    if (result.success) revalidateReviewPages(scenarioId);
    return err({ message: REVIEW_DELETE_ERROR_MESSAGE });
  }

  revalidateReviewPages(scenarioId);
  return ok(undefined);
};

type VideoTarget = {
  scenarioId: string;
  videoLinkId: string;
};

/**
 * 操作した利用者のプレイ動画を登録する。
 * ID は、保存を待たずに表示した行と同じものにするため、画面で採番する。
 */
export const createVideoAction = async (
  { scenarioId, videoLinkId }: VideoTarget,
  input: VideoFormInput,
): Promise<Result<void, SaveFailure & { field?: 'videoUrl' }>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  if (!isValidUlid(videoLinkId)) {
    return err({ message: VIDEO_SAVE_ERROR_MESSAGE });
  }
  const parsed = videoFormSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? VIDEO_SAVE_ERROR_MESSAGE,
    });
  }

  const result = await createVideo({
    ...parsed.data,
    scenarioId,
    videoLinkId,
    createdById: viewer.data,
  });
  if (!result.success) {
    const failure = toActionFailure(result.error, VIDEO_SAVE_ERROR_MESSAGE);
    if (failure.message === VIDEO_ALREADY_REGISTERED_MESSAGE) {
      // 結果の分からなかった前の登録が済んでいれば、読み直した一覧に出る
      revalidatePath(`/scenarios/${scenarioId}`);
      return err({ ...failure, field: 'videoUrl' });
    }
    logger.error`動画を登録できませんでした: ${result.error}`;
    return err(failure);
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  return ok(undefined);
};

/**
 * 操作した利用者が登録したプレイ動画を削除する。
 * 応答が届かずに送り直したとき（isResend）は、もう無ければ前の削除が済んでいるので成功とする。
 */
export const deleteVideoAction = async (
  { scenarioId, videoLinkId }: VideoTarget,
  isResend: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);

  const result = await deleteVideo(videoLinkId, viewer.data);
  if (!result.success || !(result.data || isResend)) {
    logger.error`動画を削除できませんでした（videoLinkId: ${videoLinkId}）: ${result.success ? '対象の動画がありません' : result.error}`;
    // 別の画面で削除済みなら、読み直した一覧から行が消える
    if (result.success) revalidatePath(`/scenarios/${scenarioId}`);
    return err({ message: VIDEO_DELETE_ERROR_MESSAGE });
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  return ok(undefined);
};
