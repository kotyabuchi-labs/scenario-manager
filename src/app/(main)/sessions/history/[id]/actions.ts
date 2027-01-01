'use server';

import { revalidatePath } from 'next/cache';

import { isSessionManager } from '../../participantAdapter';
import { updateSessionRecap } from './adapter';
import { RECAP_FAILED_MESSAGE } from './messages';
import { sessionRecapSchema } from './schema';

import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { SessionRecapValues } from './schema';

const logger = getAppLogger(['app', 'sessions']);

/** 主催者が、完了したセッションの結果と振り返りを書く・直す・空にする。 */
export const updateSessionRecapAction = async (
  sessionId: string,
  recap: SessionRecapValues,
): Promise<Result<void, SaveFailure>> => {
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);

    const hasPermission = await isSessionManager(sessionId, viewer.data);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const parsed = sessionRecapSchema.safeParse(recap);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? RECAP_FAILED_MESSAGE,
      });
    }

    const result = await updateSessionRecap(sessionId, parsed.data);
    if (!result.success) {
      logger.error`振り返りの保存エラー（sessionId: ${sessionId}）: ${result.error}`;
      return err(toActionFailure(result.error, RECAP_FAILED_MESSAGE));
    }

    revalidatePath(`/sessions/history/${sessionId}`);
    return ok(undefined);
  } catch (e) {
    logger.error`${RECAP_FAILED_MESSAGE}: ${e}`;
    return err({ message: RECAP_FAILED_MESSAGE });
  }
};
