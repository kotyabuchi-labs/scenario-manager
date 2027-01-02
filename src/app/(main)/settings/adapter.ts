import { isNil } from 'ramda';

import { DISCORD_DM_KINDS } from './_components/schema';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { Enums } from '@/db/types';
import type { NotificationKind } from './_components/notificationKinds';
import type { DiscordDmKind } from './_components/schema';

const logger = getAppLogger(['app', 'settings']);

type NotificationChannel = Enums<'notification_channel'>;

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

/** 本人が受け取らないと決めた種類を、届け先ごとに返す。 */
export const getNotificationOptOuts = async (
  userId: string,
): Promise<
  Result<{ discordDm: DiscordDmKind[]; push: NotificationKind[] }>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('notification_opt_outs')
      .select('channel, kind')
      .eq('user_id', userId);
    if (!isNil(error) || isNil(data)) throw error;
    const kindsOf = (target: NotificationChannel): NotificationKind[] =>
      data.filter(({ channel }) => channel === target).map(({ kind }) => kind);
    const discordDm = kindsOf('DISCORD_DM');
    return ok({
      discordDm: DISCORD_DM_KINDS.filter((kind) => discordDm.includes(kind)),
      push: kindsOf('WEB_PUSH'),
    });
  } catch (error) {
    logger.error`通知の種類の設定の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('通知の設定を取得できませんでした'));
  }
};

/** 本人が1つの種類を、渡した届け先で受け取るかを保存する。受け取らない種類だけが行を持つ。 */
export const saveNotificationKind = async (
  userId: string,
  channel: NotificationChannel,
  { kind, enabled }: { kind: NotificationKind; enabled: boolean },
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const optOut = { user_id: userId, channel, kind };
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
