import { isNil } from 'ramda';
import { z } from 'zod';

import { FeedbackCategories } from '@/db/enum';
import {
  FEEDBACK_SCREENSHOT_MAX_SIZE,
  FEEDBACK_SCREENSHOT_TYPES,
} from '@/lib/storage/feedbackScreenshotRules';

export const feedbackTextSchema = z.object({
  category: z.enum(
    [
      FeedbackCategories.BUG.value,
      FeedbackCategories.FEATURE.value,
      FeedbackCategories.UI_UX.value,
      FeedbackCategories.OTHER.value,
    ],
    {
      message: 'カテゴリを選択してください',
    },
  ),
  title: z
    .string()
    .min(1, 'タイトルを入力してください')
    .max(100, 'タイトルは100文字以内で入力してください'),
  description: z
    .string()
    .min(1, '詳細を入力してください')
    .max(2000, '詳細は2000文字以内で入力してください'),
});

export const feedbackFormSchema = feedbackTextSchema
  .extend({
    screenshot: z
      .instanceof(File, {
        error: 'スクリーンショットには画像ファイルを指定してください',
      })
      .nullable()
      .optional(),
  })
  .superRefine(({ screenshot }, context) => {
    if (isNil(screenshot)) return;

    if (!FEEDBACK_SCREENSHOT_TYPES.some((type) => type === screenshot.type)) {
      context.addIssue({
        code: 'custom',
        path: ['screenshot'],
        message: 'スクリーンショットはPNG、JPEG、WebP形式にしてください',
      });
    }
    if (screenshot.size > FEEDBACK_SCREENSHOT_MAX_SIZE) {
      context.addIssue({
        code: 'custom',
        path: ['screenshot'],
        message: 'スクリーンショットは5MB以下にしてください',
      });
    }
  });

export type FeedbackFormValues = z.infer<typeof feedbackFormSchema>;

/** 送信元のページの URL の上限（ブラウザが扱う URL の実用上の長さ） */
const PAGE_URL_MAX_LENGTH = 2048;
/** ブラウザの情報（userAgent と画面の大きさ）の上限 */
const BROWSER_INFO_MAX_LENGTH = 512;

/** 文字列なら上限で切り詰め、それ以外（未送信・ファイル）は null にする */
const truncatedText = (maxLength: number) =>
  z
    .string()
    .transform((value) => value.slice(0, maxLength))
    .nullable()
    .catch(null);

/**
 * 送信時に自動で集める送信元の情報。
 * 利用者が入力するものではないので、長すぎても送信は拒まずに切り詰める。
 */
export const feedbackContextSchema = z.object({
  pageUrl: truncatedText(PAGE_URL_MAX_LENGTH),
  browserInfo: truncatedText(BROWSER_INFO_MAX_LENGTH),
});
