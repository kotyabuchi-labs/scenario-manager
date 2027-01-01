import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'auth']);

type DiscordDmAnswerOutcome = 'saved' | 'already-answered' | 'viewer-changed';

// RPC が、本人の行を決められなかったときに返す SQLSTATE（未ログイン・未登録）
const VIEWER_CHANGED_CODES: ReadonlySet<string> = new Set(['42501', 'P0002']);

/** ログイン中の本人の、DM通知の最初の回答を保存する。回答済みかどうかは DB が保存と同時に決める。 */
export const saveDiscordDmAnswer = async (
  enabled: boolean,
): Promise<Result<DiscordDmAnswerOutcome>> => {
  try {
    const supabase = await createDbClient();
    const { data: isSaved, error } = await supabase.rpc(
      'answer_current_user_discord_dm',
      { p_enabled: enabled },
    );
    if (!isNil(error)) {
      return VIEWER_CHANGED_CODES.has(error.code)
        ? ok('viewer-changed')
        : err(new Error(error.message));
    }
    return ok(isSaved ? 'saved' : 'already-answered');
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('DM通知の回答を保存できませんでした'),
    );
  }
};

/** ログイン中の本人のDM通知の設定が、指定した値になっているか。読めなければ false。 */
export const isDiscordDmEnabledAs = async (
  enabled: boolean,
): Promise<boolean> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await selectCurrentUser(supabase)
      .select('discord_dm_enabled')
      .maybeSingle();
    if (!isNil(error)) throw error;
    return data?.discord_dm_enabled === enabled;
  } catch (error) {
    logger.error`DM通知の回答が済んでいるかを確かめられませんでした: ${error}`;
    return false;
  }
};
