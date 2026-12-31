import { isNil } from 'ramda';

import { PARTICIPANT_ERROR_MESSAGES } from '../participantAdapter';
import { PERMISSION_DENIED_CODE } from '../rpcErrorCodes';

import { userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'sessions']);

// 作成済みのチャンネルが無いときに、RPC が返す SQLSTATE
const CHANNELS_MISSING_CODE = 'PT404';

/**
 * セッションのチャンネルの削除を頼む。主催者かは DB の関数が確かめる。
 * ほかの主催者が先に消し終えていたときは、消えているので成功とする
 */
export const requestChannelDeletion = async (
  sessionId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('request_session_channel_deletion', {
      p_session_id: sessionId,
    });
    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (!isNil(error) && error.code !== CHANNELS_MISSING_CODE) {
      throw new Error(error.message);
    }
    return ok(undefined);
  } catch (e) {
    logger.error`チャンネルの削除の依頼のエラー（sessionId: ${sessionId}）: ${e}`;
    return err(new Error('チャンネルの削除を頼めませんでした'));
  }
};
