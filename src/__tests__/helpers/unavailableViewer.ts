import { err } from '@/types/result';

import type { CurrentUserFailure } from '@/lib/currentUser';

/**
 * 障害で利用者を確認できないときの `@/lib/currentUser` の代わり。
 * `vi.mock('@/lib/currentUser', () => import('@/__tests__/helpers/unavailableViewer'))` の形で使う。
 */
export const getCurrentViewer = async () =>
  err<CurrentUserFailure>({
    reason: 'unavailable',
    message: '利用者を確認できませんでした',
  });
export const getCurrentUserId = getCurrentViewer;
