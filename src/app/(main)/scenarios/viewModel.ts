import { getAllSystems, getAllTags } from './adapter';

import { getAppLogger } from '@/lib/logger';

const logger = getAppLogger(['app', 'scenarios']);

/** 絞り込みに使うシステムとタグ。どちらかを取得できなければ null を返し、画面に再試行を出させる。 */
export const getScenarioMasters = async () => {
  const [systems, tags] = await Promise.all([getAllSystems(), getAllTags()]);
  if (!systems.success) {
    logger.error`Systems fetch error: ${systems.error}`;
  }
  if (!tags.success) {
    logger.error`Tags fetch error: ${tags.error}`;
  }
  return systems.success && tags.success
    ? { systems: systems.data, tags: tags.data }
    : null;
};
