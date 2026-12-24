'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { isSessionManager } from '../../../participantAdapter';
import {
  canSubmitAvailabilityInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { replaceAvailabilityTimeBlocks } from './adapter';
import { saveAvailabilityTimeBlocksSchema } from './schema';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { ParticipantStatuses } from '@/db/enum';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { AvailabilityTimeBlockRow } from './interface';
import type { SaveAvailabilityTimeBlocksValues } from './schema';

const logger = getAppLogger(['app', 'sessions', 'availability']);

/**
 * 承認済み参加者（観戦含む）またはセッション管理者のみスケジュールを提出可能
 */
const canSubmitAvailability = async (
  sessionId: string,
  userId: string,
): Promise<boolean> => {
  const dbClient = await createDbClient();

  const [{ data: participant }, isManager] = await Promise.all([
    dbClient
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
      .maybeSingle(),
    isSessionManager(sessionId, userId),
  ]);

  return !isNil(participant) || isManager;
};

export const saveAvailabilityTimeBlocksAction = async (
  sessionId: string,
  data: SaveAvailabilityTimeBlocksValues,
): Promise<Result<AvailabilityTimeBlockRow[], ActionFailure>> => {
  const failureMessage = '時間を置いて再試行してください';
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
      return err(toActionFailure(phasesResult.error, failureMessage));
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
      parsed.data.timeBlocks,
    );
    if (!result.success) {
      logger.error`スケジュール保存エラー: ${result.error}`;
      return err(toActionFailure(result.error, failureMessage));
    }

    revalidateSession(sessionId);
    revalidatePath(`/sessions/${sessionId}/schedule/availability`);
    revalidatePath(`/sessions/${sessionId}/schedule/confirm`);

    return ok(result.data);
  } catch (e) {
    logger.error`スケジュールの保存に失敗しました: ${e}`;
    return err({ message: failureMessage });
  }
};
