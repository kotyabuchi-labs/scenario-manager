import { isNil } from 'ramda';

import { PHASE_DENIED_MESSAGE } from '../../sessionPhase';

import { SessionPhases } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { SessionRecapValues } from './schema';

const logger = getAppLogger(['app', 'sessions']);

/** 何も書かれていない欄は、空の文字ではなく NULL で持つ。 */
export const toRecapColumns = ({ result, body }: SessionRecapValues) => ({
  recap_result: result === '' ? null : result,
  recap_body: body === '' ? null : body,
});

/**
 * 結果と振り返りを読む。書かれていない欄は空の文字にする。
 * 見てよいのは主催者と参加が確定した人だけで、それ以外の人には DB が行を返さず null になる。
 */
export const getSessionRecap = async (
  sessionId: string,
): Promise<Result<SessionRecapValues | null>> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .rpc('get_session_recap', { p_session_id: sessionId }, { get: true })
    .select('recap_result, recap_body')
    .maybeSingle();
  if (!isNil(error)) {
    logger.error`振り返りの取得エラー（sessionId: ${sessionId}）: ${error.message}`;
    return err(new Error('振り返りを取得できませんでした'));
  }
  return ok(
    isNil(data)
      ? null
      : { result: data.recap_result ?? '', body: data.recap_body ?? '' },
  );
};

/** 完了したセッションの結果と振り返りを置き換える。権限は呼び出し元の Action が確かめる。 */
export const updateSessionRecap = async (
  sessionId: string,
  recap: SessionRecapValues,
): Promise<Result<void>> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('game_sessions')
    .update(toRecapColumns(recap))
    .eq('game_session_id', sessionId)
    .eq('session_phase', SessionPhases.COMPLETED.value)
    .select('game_session_id');
  if (!isNil(error)) return err(new Error(error.message));
  return isNil(data) || data.length === 0
    ? err(userFacingError(PHASE_DENIED_MESSAGE))
    : ok(undefined);
};
