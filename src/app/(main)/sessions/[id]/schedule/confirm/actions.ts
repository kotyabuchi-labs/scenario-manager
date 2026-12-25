'use server';

import { revalidatePath } from 'next/cache';

import { isSessionManager } from '../../../participantAdapter';
import {
  canConfirmScheduleInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { replaceConfirmedScheduleTimeBlocks } from './adapter';
import { confirmScheduleTimeBlocksSchema } from './schema';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ConfirmedScheduleTimeBlockRow } from '../availability/interface';
import type { ConfirmScheduleTimeBlocksValues } from './schema';

const logger = getAppLogger(['app', 'sessions']);

export const confirmScheduleTimeBlocksAction = async (
  sessionId: string,
  data: ConfirmScheduleTimeBlocksValues,
): Promise<Result<ConfirmedScheduleTimeBlockRow[], SaveFailure>> => {
  const failureMessage =
    '日程を保存できませんでした。時間を置いて再試行してください';
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await isSessionManager(sessionId, userId);
    if (!hasPermission) {
      return err({ message: 'この操作を行う権限がありません' });
    }

    const phasesResult = await getSchedulingPhases(sessionId);
    if (!phasesResult.success) {
      return err(
        toActionFailure(
          phasesResult.error,
          '日程の状態を確認できませんでした。時間を置いて再試行してください',
        ),
      );
    }
    if (!canConfirmScheduleInCurrentPhase(phasesResult.data.sessionPhase)) {
      return err({ message: '準備中フェーズでのみ日程を確定できます' });
    }

    const parsed = confirmScheduleTimeBlocksSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    const result = await replaceConfirmedScheduleTimeBlocks(
      sessionId,
      userId,
      parsed.data,
    );
    if (!result.success) {
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    revalidatePath(`/sessions/${sessionId}/schedule/confirm`);

    return ok(result.data);
  } catch (e) {
    logger.error`${failureMessage}: ${e}`;
    return err({ message: failureMessage });
  }
};
