'use server';

import { revalidatePath } from 'next/cache';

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
