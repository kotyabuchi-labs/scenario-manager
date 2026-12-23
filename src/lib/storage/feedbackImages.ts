import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { FEEDBACK_IMAGE_TYPES } from './feedbackImageRules';

type CloudflareEnv = { FEEDBACK_SCREENSHOTS?: R2Bucket };
type FeedbackImageType = (typeof FEEDBACK_IMAGE_TYPES)[number];

const logger = getAppLogger(['app', 'feedback']);

/** フィードバックの画像（スクリーンショットと要素の見た目）を置くバケットを返す。 */
export const getFeedbackImageBucket = (): R2Bucket => {
  const { env } = getCloudflareContext();
  const bucket = (env as CloudflareEnv).FEEDBACK_SCREENSHOTS;
  if (isNil(bucket)) {
    throw new Error('ストレージが設定されていません');
  }
  return bucket;
};

/** 先頭バイトがこの並びと一致するか（offset から比べる） */
const startsWithBytes = (
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0,
): boolean => signature.every((byte, index) => bytes[offset + index] === byte);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
/** "RIFF" と、8バイト目からの "WEBP" */
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];
const WEBP_SIGNATURE_OFFSET = 8;

/**
 * ファイルの先頭バイトから画像の形式を判定する。
 * ブラウザが申告する MIME タイプは書き換えられるため、保存の前に中身で確かめる。
 */
export const detectFeedbackImageType = (
  bytes: Uint8Array,
): FeedbackImageType | null => {
  if (startsWithBytes(bytes, PNG_SIGNATURE)) return 'image/png';
  if (startsWithBytes(bytes, JPEG_SIGNATURE)) return 'image/jpeg';
  if (
    startsWithBytes(bytes, RIFF_SIGNATURE) &&
    startsWithBytes(bytes, WEBP_SIGNATURE, WEBP_SIGNATURE_OFFSET)
  ) {
    return 'image/webp';
  }
  return null;
};

/** 画像をまとめて R2 から削除する。無いキーが混ざっていても成功する。 */
export const deleteFeedbackImages = async (
  keys: string[],
): Promise<Result<void>> => {
  if (keys.length === 0) return ok(undefined);
  try {
    await getFeedbackImageBucket().delete(keys);
    return ok(undefined);
  } catch (error) {
    logger.error`フィードバックの画像を削除できませんでした（${keys}）: ${error}`;
    return err(new Error('画像を削除できませんでした'));
  }
};
