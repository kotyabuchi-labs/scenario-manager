import { notFound } from 'next/navigation';

import { listFeedbackDeletions } from './adapter';

import { Roles } from '@/db/enum';
import { getAppLogger } from '@/lib/logger';
import { getPageViewer } from '@/lib/pageViewerId';

const logger = getAppLogger(['app', 'feedback']);

/**
 * 運営以外には、見つからないページとして扱う。
 * 利用者を確認できない・読み出しに失敗したら投げて、error.tsx の再試行の画面を出す。
 */
export const getFeedbackDeletionsViewModel = async () => {
  const viewer = await getPageViewer();
  if (viewer?.role !== Roles.MODERATOR.value) notFound();

  const result = await listFeedbackDeletions();
  if (!result.success) {
    logger.error`削除の記録を読めませんでした: ${result.error}`;
    throw result.error;
  }
  return { deletions: result.data };
};
