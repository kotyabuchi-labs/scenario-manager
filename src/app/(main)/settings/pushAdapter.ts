import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { PushSubscriptionInput } from './_components/pushSchema';

const logger = getAppLogger(['app', 'settings']);

/** ログイン中の本人の届け先として保存し、その ID を返す。前に別の利用者が使っていた届け先は、本人だけのものになる。 */
export const savePushSubscription = async ({
  endpoint,
  keys,
}: PushSubscriptionInput): Promise<Result<string>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: endpoint,
      p_p256dh: keys.p256dh,
      p_auth: keys.auth,
    });
    if (!isNil(error)) return err(new Error(error.message));
    return isNil(data)
      ? err(new Error('届け先を保存できませんでした'))
      : ok(data);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('届け先を保存できませんでした'),
    );
  }
};

/** ログイン中の本人の届け先を消す。もう無ければ何もしない。 */
export const deletePushSubscription = async (
  subscriptionId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('delete_push_subscription', {
      p_subscription_id: subscriptionId,
    });
    return isNil(error) ? ok(undefined) : err(new Error(error.message));
  } catch (e) {
    return err(e instanceof Error ? e : new Error('届け先を消せませんでした'));
  }
};

/** いまも、ログイン中の本人の届け先か。 */
export const hasPushSubscription = async (
  subscriptionId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('has_push_subscription', {
      p_subscription_id: subscriptionId,
    });
    if (!isNil(error)) throw new Error(error.message);
    return ok(data === true);
  } catch (e) {
    logger.error`プッシュ通知の届け先を確認できませんでした: ${e}`;
    return err(new Error('プッシュ通知の届け先を確認できませんでした'));
  }
};
