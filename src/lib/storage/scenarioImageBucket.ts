import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';

type CloudflareEnv = { SCENARIO_IMAGES?: R2Bucket };

/** シナリオの画像と、写した Discord のアイコンを置くバケットを返す。 */
export const getScenarioImageBucket = (): R2Bucket => {
  const { env } = getCloudflareContext();
  const bucket = (env as CloudflareEnv).SCENARIO_IMAGES;
  if (isNil(bucket)) throw new Error('ストレージが設定されていません');
  return bucket;
};
