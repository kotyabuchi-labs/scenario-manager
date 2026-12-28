import { cache } from 'react';

import {
  type CurrentUserFailure,
  getCurrentUserId,
  getCurrentViewer,
} from '@/lib/currentUser';

import type { CurrentAppUser } from '@/db/helpers';
import type { Result } from '@/types/result';

/**
 * 未ログインと、初回の登録を終えていない人は null にする。
 * 確認できなかったときは投げて、同じ階層の error.tsx に再試行の画面を出させる。
 */
const viewerOrNull = <T>(viewer: Result<T, CurrentUserFailure>): T | null => {
  if (viewer.success) return viewer.data;
  if (viewer.error.reason === 'unavailable')
    throw new Error(viewer.error.message);
  return null;
};

/** 画面を開いた利用者の ID。メタデータと本文の両方で要るので、1つの要求の中で使い回す。 */
export const getPageViewerId = cache(
  async (): Promise<string | null> => viewerOrNull(await getCurrentUserId()),
);

/** 画面を開いた利用者の ID と役割。 */
export const getPageViewer = async (): Promise<CurrentAppUser | null> =>
  viewerOrNull(await getCurrentViewer());
