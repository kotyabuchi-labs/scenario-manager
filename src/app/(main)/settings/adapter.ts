import { isNil } from 'ramda';

import { DISCORD_DM_KINDS } from './_components/schema';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { DiscordDmKind, DiscordDmKindInput } from './_components/schema';

const logger = getAppLogger(['app', 'settings']);
const CHANNEL = 'DISCORD_DM';

/** ログイン中の本人の、Discord DM通知の受信設定と回答日時を保存する。対象の行は DB が本人から決める。 */
export const saveDiscordDmPreference = async (
  enabled: boolean,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('set_current_user_discord_dm', {
      p_enabled: enabled,
    });
    return isNil(error) ? ok(undefined) : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('通知の設定を保存できませんでした'),
    );
  }
};

/** 本人が Discord DM通知で受け取らないと決めた種類を返す。 */
export const getDiscordDmOptOuts = async (
  userId: string,
): Promise<Result<DiscordDmKind[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('notification_opt_outs')
      .select('kind')
      .eq('user_id', userId)
      .eq('channel', CHANNEL);
    if (!isNil(error) || isNil(data)) throw error;
    const optOuts = new Set<string>(data.map(({ kind }) => kind));
    return ok(DISCORD_DM_KINDS.filter((kind) => optOuts.has(kind)));
  } catch (error) {
    logger.error`Discord DM通知の種類の設定の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('通知の設定を取得できませんでした'));
  }
};

/** 本人が Discord DM通知の1つの種類を受け取るかを保存する。受け取らない種類だけが行を持つ。 */
export const saveDiscordDmKind = async (
  userId: string,
  { kind, enabled }: DiscordDmKindInput,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const optOut = { user_id: userId, channel: CHANNEL, kind } as const;
    const optOuts = supabase.from('notification_opt_outs');
    const { error } = enabled
      ? await optOuts.delete().match(optOut)
      : await optOuts.upsert(optOut, { ignoreDuplicates: true });
    return isNil(error) ? ok(undefined) : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('通知の設定を保存できませんでした'),
    );
  }
};
