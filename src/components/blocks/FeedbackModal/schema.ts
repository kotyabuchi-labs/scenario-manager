import { isNil } from 'ramda';
import { z } from 'zod';

import { extractValues, FeedbackCategories } from '@/db/enum';
import {
  FEEDBACK_ELEMENT_LABEL_MAX_LENGTH,
  FEEDBACK_ELEMENT_SELECTOR_MAX_LENGTH,
  FeedbackElementKinds,
} from '@/lib/feedbackElement';
import {
  FEEDBACK_ELEMENT_IMAGE_MAX_SIZE,
  FEEDBACK_IMAGE_TYPES,
} from '@/lib/storage/feedbackImageRules';
import { FEEDBACK_SCREENSHOT_MAX_SIZE } from '@/lib/storage/feedbackScreenshotRules';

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
  // 題名と詳細の上限を変えるときは、DB の CHECK と text_similarity の切る長さも直す
  title: z
    .string()
    .trim()
    .min(1, 'タイトルを入力してください')
    .max(100, 'タイトルは100文字以内で入力してください'),
  description: z
    .string()
    .trim()
    .min(1, '詳細を入力してください')
    .max(2000, '詳細は2000文字以内で入力してください'),
});

/** 1文字以上、上限以下か。DB の char_length と同じく、絵文字も1文字と数える */
const isFilledUpTo = (value: string, maxLength: number) => {
  const { length } = [...value];
  return length > 0 && length <= maxLength;
};

/** 画面から選んだ要素。画像のほかの項目 */
const feedbackElementFieldsSchema = z.object({
  label: z
    .string()
    .refine((value) => isFilledUpTo(value, FEEDBACK_ELEMENT_LABEL_MAX_LENGTH))
    .nullable(),
  kind: z.enum(extractValues(FeedbackElementKinds)),
  selector: z
    .string()
    .refine((value) =>
      isFilledUpTo(value, FEEDBACK_ELEMENT_SELECTOR_MAX_LENGTH),
    ),
  positionX: z.number().int(),
  positionY: z.number().int(),
  width: z.number().int().min(0),
  height: z.number().int().min(0),
});

/** 画面から選んだ要素と、選んだ時点の見た目の画像 */
const feedbackElementSchema = feedbackElementFieldsSchema.extend({
  image: z
    .instanceof(File)
    .refine(
      ({ type, size }) =>
        FEEDBACK_IMAGE_TYPES.some((allowed) => allowed === type) &&
        size <= FEEDBACK_ELEMENT_IMAGE_MAX_SIZE,
    )
    .nullable(),
});

/** JSON として読めなければ undefined にし、続けて確かめるスキーマに断らせる */
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export type FeedbackElement = z.infer<typeof feedbackElementSchema>;

export const feedbackFormSchema = feedbackTextSchema
  .extend({
    screenshot: z
      .instanceof(File, {
        error: 'スクリーンショットには画像ファイルを指定してください',
      })
      .nullable()
      .optional(),
    element: feedbackElementSchema.nullable().optional(),
  })
  .superRefine(({ screenshot }, context) => {
    if (isNil(screenshot)) return;

    if (!FEEDBACK_IMAGE_TYPES.some((type) => type === screenshot.type)) {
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

/** 投稿の API が受け取る項目。要素は、画像だけを別のファイルで受け取る。 */
export const feedbackPostFormSchema = z.object({
  feedbackId: z.string(),
  category: z.string(),
  title: z.string(),
  description: z.string(),
  pageUrl: z.string(),
  browserInfo: z.string(),
  appVersion: z.string().optional(),
  screenshot: z.instanceof(File).optional(),
  element: z
    .string()
    .transform(parseJson)
    .pipe(feedbackElementFieldsSchema.nullable()),
  elementImage: z.instanceof(File).optional(),
});

/** 投稿の内容。文章と画像の決まりは、保存の処理が feedbackFormSchema で確かめる。 */
export type FeedbackPost = Omit<
  z.infer<typeof feedbackPostFormSchema>,
  'feedbackId' | 'element' | 'elementImage'
> & { element?: FeedbackElement | null | undefined };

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
  /** 送った人が開いていた画面のコミット ID。正しくない値でも、送信は拒まない */
  appVersion: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .nullable()
    .catch(null),
});

export type FeedbackContext = z.infer<typeof feedbackContextSchema>;
