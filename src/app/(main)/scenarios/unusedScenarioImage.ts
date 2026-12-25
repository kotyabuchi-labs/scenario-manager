import { isNil } from 'ramda';

import { isScenarioImageUsed } from './adapter';

import { getAppLogger } from '@/lib/logger';
import { getScenarioImageBucket } from '@/lib/storage/scenarioImageBucket';
import { toScenarioImageKey } from '@/lib/storage/scenarioImages';

const logger = getAppLogger(['app', 'scenarios']);

/**
 * アップロードした画像を、どのシナリオからも使われていなければ消す。
 * 消すと元に戻せないので、使われていないと確かめられないときは残す。
 * 後片付けなので、失敗しても呼び出し元の結果は変えず、記録だけを残す。
 */
export const deleteUnusedScenarioImage = async (
  url: string | null | undefined,
): Promise<void> => {
  const key = isNil(url) ? null : toScenarioImageKey(url);
  if (isNil(key)) return;

  const used = await isScenarioImageUsed(key);
  if (!used.success) {
    logger.error`画像の使われ方を確認できず、残しました（${key}）: ${used.error}`;
    return;
  }
  if (used.data) return;

  try {
    await getScenarioImageBucket().delete(key);
  } catch (error) {
    logger.error`使わなくなった画像を消せませんでした（${key}）: ${error}`;
  }
};
