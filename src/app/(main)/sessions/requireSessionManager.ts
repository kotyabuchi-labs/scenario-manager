import {
  isSessionManager,
  PARTICIPANT_ERROR_MESSAGES,
} from './participantAdapter';

import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

/**
 * 主催者だけができる操作の入り口で、ログイン中の利用者がセッションの主催者であることを確かめ、その ID を返す。
 * 主催者かを確かめられなかったときは、権限が無いときと区別できるように例外を投げる
 */
export const requireSessionManager = async (
  sessionId: string,
): Promise<Result<string, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;
  return (await isSessionManager(sessionId, viewer.data))
    ? ok(viewer.data)
    : err({ message: PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION });
};
