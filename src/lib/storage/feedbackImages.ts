import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

type CloudflareEnv = { FEEDBACK_SCREENSHOTS?: R2Bucket };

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
