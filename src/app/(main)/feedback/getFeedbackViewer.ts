import { cache } from 'react';

import { Roles } from '@/db/enum';
import { type CurrentUserFailure, getCurrentViewer } from '@/lib/currentUser';
import { ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';

type FeedbackViewer = { userId: string; isModerator: boolean };

/**
 * フィードバックを見ている・操作している利用者と、運営かどうか。
 * 確認できなければ、未ログイン・未登録・障害のどれかを返す。レイアウトとページでは結果を共有する。
 */
export const getFeedbackViewer = cache(
  async (): Promise<Result<FeedbackViewer, CurrentUserFailure>> => {
    const viewer = await getCurrentViewer();
    if (!viewer.success) return viewer;
    const { userId, role } = viewer.data;
    return ok({ userId, isModerator: role === Roles.MODERATOR.value });
  },
);

/** ログインや登録で直せる理由はその文言を、障害はその操作の固定の文言を返す */
export const toViewerFailure = (
  { reason, message }: CurrentUserFailure,
  fallback: string,
): ActionFailure => ({
  message: reason === 'unavailable' ? fallback : message,
});
