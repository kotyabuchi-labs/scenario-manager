'use server';

import { revalidatePath } from 'next/cache';

import { SCHEDULE_CONFIRM_FAILED_MESSAGE } from '../failureMessages';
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
  isResend = false,
): Promise<Result<ConfirmedScheduleTimeBlockRow[], SaveFailure>> => {
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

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
      isResend,
    );
    if (!result.success) {
      return err(
        toActionFailure(result.error, SCHEDULE_CONFIRM_FAILED_MESSAGE),
      );
    }

    revalidateSession(sessionId);
    revalidatePath(`/sessions/${sessionId}/schedule/confirm`);

    return ok(result.data);
  } catch (e) {
    logger.error`${SCHEDULE_CONFIRM_FAILED_MESSAGE}: ${e}`;
    return err({ message: SCHEDULE_CONFIRM_FAILED_MESSAGE });
  }
};
