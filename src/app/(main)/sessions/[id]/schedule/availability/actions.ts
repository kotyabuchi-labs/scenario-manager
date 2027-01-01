'use server';

import { revalidatePath } from 'next/cache';

import {
  canSubmitAvailabilityInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { AVAILABILITY_SAVE_FAILED_MESSAGE } from '../failureMessages';
import {
  canSubmitAvailability,
  replaceAvailabilityTimeBlocks,
} from './adapter';
import { saveAvailabilityTimeBlocksSchema } from './schema';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { AvailabilityTimeBlockRow } from './interface';
import type { SaveAvailabilityTimeBlocksValues } from './schema';

const logger = getAppLogger(['app', 'sessions', 'availability']);

export const saveAvailabilityTimeBlocksAction = async (
  sessionId: string,
  data: SaveAvailabilityTimeBlocksValues,
  isResend = false,
): Promise<Result<AvailabilityTimeBlockRow[], SaveFailure>> => {
  try {
    const viewer = await getCurrentUserId();
    if (!viewer.success) return err(viewer.error);
    const userId = viewer.data;

    const hasPermission = await canSubmitAvailability(sessionId, userId);
    if (!hasPermission) {
      return err({ message: '承認済み参加者または主催者のみ提出可能です' });
    }

    const phasesResult = await getSchedulingPhases(sessionId);
    if (!phasesResult.success) {
      return err(
        toActionFailure(phasesResult.error, AVAILABILITY_SAVE_FAILED_MESSAGE),
      );
    }
    if (
      !canSubmitAvailabilityInCurrentPhase(
        phasesResult.data.sessionPhase,
        phasesResult.data.schedulePhase,
      )
    ) {
      return err({ message: '現在のフェーズではスケジュールを提出できません' });
    }

    const parsed = saveAvailabilityTimeBlocksSchema.safeParse(data);
    if (!parsed.success) {
      return err({
        message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
      });
    }

    const result = await replaceAvailabilityTimeBlocks(
      sessionId,
      userId,
      parsed.data,
      isResend,
    );
    if (!result.success) {
      logger.error`スケジュール保存エラー: ${result.error}`;
      return err(
        toActionFailure(result.error, AVAILABILITY_SAVE_FAILED_MESSAGE),
      );
    }

    revalidateSession(sessionId);
    revalidatePath(`/sessions/${sessionId}/schedule/availability`);
    revalidatePath(`/sessions/${sessionId}/schedule/confirm`);

    return ok(result.data);
  } catch (e) {
    logger.error`スケジュールの保存に失敗しました: ${e}`;
    return err({ message: AVAILABILITY_SAVE_FAILED_MESSAGE });
  }
};
