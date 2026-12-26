import { isNil } from 'ramda';

import { PARTICIPANT_ERROR_MESSAGES } from '../../participantAdapter';
import { PERMISSION_DENIED_CODE, PHASE_DENIED_CODE } from '../../rpcErrorCodes';
import { PHASE_DENIED_MESSAGE } from '../../sessionPhase';

import { userFacingError } from '@/lib/actionFailure';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

/**
 * 選んだ利用者に招待の通知を届け、届けた人数を返す。
 * 招待済みの人・主催者・申請中か確定の参加者には届けない
 */
export const inviteToSession = async (
  sessionId: string,
  userIds: string[],
): Promise<Result<number>> => {
  try {
    const supabase = await createDbClient();
    const { data: invited, error } = await supabase.rpc('invite_to_session', {
      p_session_id: sessionId,
      p_user_ids: userIds,
    });

    if (error?.code === PHASE_DENIED_CODE) {
      return err(userFacingError(PHASE_DENIED_MESSAGE));
    }
    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (!isNil(error) || isNil(invited)) {
      return err(new Error(error?.message ?? '招待した人数を読めませんでした'));
    }
    return ok(invited);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 招待の通知が残っている利用者の ID。DB は主催者にだけ返す */
export const getInvitedUserIds = async (
  sessionId: string,
): Promise<Result<string[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('get_session_invited_user_ids', {
      p_session_id: sessionId,
    });
    if (!isNil(error)) return err(new Error(error.message));
    return ok(data ?? []);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
