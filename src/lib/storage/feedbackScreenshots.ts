import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import {
  FEEDBACK_SCREENSHOT_EXTENSIONS,
  FEEDBACK_SCREENSHOT_MAX_SIZE,
  FEEDBACK_SCREENSHOT_PREFIX,
  FEEDBACK_SCREENSHOT_TYPES,
} from './feedbackScreenshotRules';
import { detectImageType } from './imageType';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

type CloudflareEnv = { FEEDBACK_SCREENSHOTS?: R2Bucket };

const logger = getAppLogger(['app', 'feedback']);
const INVALID_TYPE_MESSAGE =
  'スクリーンショットはPNG、JPEG、WebP形式にしてください';
const SCREENSHOT_KEY_PATTERN =
  /^feedback-screenshots\/\d+-[0-9a-f-]{36}\.(png|jpg|webp)$/;

const getScreenshotBucket = (): R2Bucket => {
  const { env } = getCloudflareContext();
  const bucket = (env as CloudflareEnv).FEEDBACK_SCREENSHOTS;
  if (isNil(bucket)) {
    throw new Error('ストレージが設定されていません');
  }
  return bucket;
};

/** スクリーンショットの形式とサイズを検査する。 */
export const validateScreenshotFile = (file: File): Result<File> => {
  if (!FEEDBACK_SCREENSHOT_TYPES.some((type) => type === file.type)) {
    return err(new Error(INVALID_TYPE_MESSAGE));
  }
  if (file.size > FEEDBACK_SCREENSHOT_MAX_SIZE) {
    return err(new Error('スクリーンショットは5MB以下にしてください'));
  }
  return ok(file);
};

/** MIMEタイプから拡張子を決め、スクリーンショットのキーを生成する。 */
export const buildScreenshotKey = (file: File): string => {
  const type = FEEDBACK_SCREENSHOT_TYPES.find((type) => type === file.type);
  if (isNil(type)) {
    throw new Error(INVALID_TYPE_MESSAGE);
  }
  const extension = FEEDBACK_SCREENSHOT_EXTENSIONS[type];
  return `${FEEDBACK_SCREENSHOT_PREFIX}${Date.now()}-${crypto.randomUUID()}.${extension}`;
};

/** スクリーンショットの保存先で使うキーの形式かを確かめる。 */
export const isScreenshotKey = (key: string): boolean =>
  SCREENSHOT_KEY_PATTERN.test(key);

/** 検証済みのスクリーンショットをR2に保存し、キーを返す。 */
export const putScreenshot = async (file: File): Promise<Result<string>> => {
  const validated = validateScreenshotFile(file);
  if (!validated.success) return validated;

  try {
    const arrayBuffer = await file.arrayBuffer();
    // 申告された形式と中身が食い違うもの（拡張子を変えただけのファイルなど）は保存しない
    if (detectImageType(new Uint8Array(arrayBuffer)) !== file.type) {
      return err(new Error(INVALID_TYPE_MESSAGE));
    }
    const bucket = getScreenshotBucket();
    const key = buildScreenshotKey(file);
    await bucket.put(key, arrayBuffer, {
      httpMetadata: { contentType: file.type },
    });
    return ok(key);
  } catch (error) {
    logger.error`スクリーンショットを保存できませんでした: ${error}`;
    return err(
      error instanceof Error
        ? error
        : new Error('スクリーンショットを保存できませんでした'),
    );
  }
};

/** R2からスクリーンショットを削除する。 */
export const deleteScreenshot = async (key: string): Promise<Result<void>> => {
  try {
    const bucket = getScreenshotBucket();
    if (!isScreenshotKey(key)) {
      return err(new Error('スクリーンショットのキーが不正です'));
    }
    await bucket.delete(key);
    return ok(undefined);
  } catch (error) {
    return err(
      error instanceof Error
        ? error
        : new Error('スクリーンショットを削除できませんでした'),
    );
  }
};

/** R2からスクリーンショットの本文とメタデータを取得する。 */
export const getScreenshot = async (
  key: string,
): Promise<Result<R2ObjectBody | null>> => {
  try {
    const bucket = getScreenshotBucket();
    return ok(await bucket.get(key));
  } catch (error) {
    logger.error`スクリーンショットを取得できませんでした: ${error}`;
    return err(
      error instanceof Error
        ? error
        : new Error('スクリーンショットを取得できませんでした'),
    );
  }
};
