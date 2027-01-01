'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { deletePushSubscription } from '@/app/(main)/settings/pushAdapter';
import { getCurrentUserId } from '@/lib/currentUser';
import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import {
  forgetPushSubscriptionId,
  readPushSubscriptionId,
} from '@/lib/webPush/subscriptionCookie';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';

const logger = getAppLogger(['app', 'auth']);

const LOGOUT_FAILED = err({ message: 'ログアウトできませんでした' });

/** このブラウザに、本人あてのプッシュ通知が届かないようにする。 */
const removePushSubscription = async (): Promise<Result<void>> => {
  const subscriptionId = await readPushSubscriptionId();
  if (isNil(subscriptionId)) return ok(undefined);
  const user = await getCurrentUserId();
  if (!user.success) {
    // ログインが切れていると消せない。画面からのログアウトなら、ブラウザの登録の取り消しで止まる
    return user.error.reason === 'unavailable'
      ? err(new Error(user.error.message))
      : ok(undefined);
  }
  return deletePushSubscription(subscriptionId);
};

/** 使っているブラウザだけをログアウトしてトップへ移る。戻り値があるのは失敗したときだけ。 */
export const logout = async (): Promise<Result<void, ActionFailure>> => {
  // サインアウトすると本人の届け先を消せなくなるので、先に消す
  const removed = await removePushSubscription();
  if (!removed.success) {
    logger.error`プッシュ通知の届け先を消せず、ログアウトに失敗しました: ${removed.error}`;
    return LOGOUT_FAILED;
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (!isNil(error)) {
    logger.error`ログアウトに失敗しました: ${error}`;
    return LOGOUT_FAILED;
  }
  const cookieStore = await cookies();
  try {
    cookieStore.delete(DISCORD_LOGIN_MARKER_NAME);
    await forgetPushSubscriptionId();
  } catch {
    // /logout を直接開いたときは画面の描画中で、Cookie を書き換えられない。
    // どちらも、残っても本人がログインしている間しか使われない
  }
  redirect('/');
};
