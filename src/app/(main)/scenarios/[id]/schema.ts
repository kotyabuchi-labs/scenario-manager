import { isNil } from 'ramda';
import { z } from 'zod';

import { toVideoUrl } from './videoUrl';

const REVIEW_COMMENT_MAX_LENGTH = 2000;

/** 書いていない感想は null にそろえる。 */
const reviewComment = (label: string) =>
  z
    .string()
    .max(
      REVIEW_COMMENT_MAX_LENGTH,
      `${label}は${REVIEW_COMMENT_MAX_LENGTH}文字以内で入力してください`,
    )
    .nullish()
    .transform((comment) => (comment?.trim() ? comment : null));

/**
 * レビュー投稿フォームのバリデーションスキーマ
 * 要件: requirements-scenarios-review.md
 *
 * - rating: 1〜5の整数（任意）
 * - openComment: 公開コメント・最大2000文字（任意）
 * - spoilerComment: ネタバレコメント・最大2000文字（任意）
 */
export const reviewFormSchema = z.object({
  rating: z
    .number()
    .int('評価は整数で入力してください')
    .min(1, '評価は1以上で入力してください')
    .max(5, '評価は5以下で入力してください')
    .nullish()
    .transform((rating) => rating ?? null),
  openComment: reviewComment('公開コメント'),
  spoilerComment: reviewComment('ネタバレコメント'),
});

// スキーマから型を導出
export type ReviewFormInput = z.input<typeof reviewFormSchema>;
export type ReviewFormValues = z.infer<typeof reviewFormSchema>;

/** ログインし直したあとに戻す、書きかけのレビュー。userReviewId は編集していたレビュー */
const reviewDraftSchema = z.object({
  userReviewId: z.string().nullable(),
  values: reviewFormSchema,
});

export type ReviewDraft = z.infer<typeof reviewDraftSchema>;

export const parseReviewDraft = (value: unknown) =>
  reviewDraftSchema.safeParse(value).data;

export const VIDEO_TITLE_MAX_LENGTH = 100;

/**
 * プレイ動画の登録フォームのバリデーションスキーマ
 * 要件: requirements-scenarios-video.md
 *
 * videoUrl は、サイトごとの1つの書き方にそろえて返す。
 */
export const videoFormSchema = z.object({
  videoUrl: z
    .string()
    .refine((input) => !isNil(toVideoUrl(input)), {
      message: 'YouTube かニコニコ動画の、動画の URL を入力してください',
    })
    .transform((input) => toVideoUrl(input) ?? input),
  title: z
    .string()
    .trim()
    .min(1, 'タイトルを入力してください')
    .max(
      VIDEO_TITLE_MAX_LENGTH,
      `タイトルは${VIDEO_TITLE_MAX_LENGTH}文字以内で入力してください`,
    ),
  sessionId: z.string(),
  spoiler: z.boolean(),
});

export type VideoFormInput = z.input<typeof videoFormSchema>;
export type VideoFormValues = z.infer<typeof videoFormSchema>;

/** ログインし直したあとに戻す、書きかけの登録。書いたままの URL を戻すので、検証はしない */
const videoDraftSchema = videoFormSchema.extend({
  videoUrl: z.string(),
  title: z.string(),
});

export const parseVideoDraft = (value: unknown) =>
  videoDraftSchema.safeParse(value).data;
