import { cookies } from 'next/headers';

/** このブラウザの届け先の行（push_subscriptions）を覚えておく Cookie。 */
const PUSH_SUBSCRIPTION_COOKIE = 'push-subscription';

/** ブラウザが Cookie を残す期間の上限 */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/** このブラウザの届け先の ID。プッシュ通知をオンにしていなければ null */
export const readPushSubscriptionId = async () => {
  const cookieStore = await cookies();
  // 消した直後は、同じリクエストの中で空の値として残る
  return (
    cookieStore
      .getAll()
      .find(
        ({ name, value }) => name === PUSH_SUBSCRIPTION_COOKIE && value !== '',
      )?.value ?? null
  );
};

/** このブラウザの届け先を覚える。本人の行かどうかは、使うたびに DB が確かめる。 */
export const rememberPushSubscriptionId = async (subscriptionId: string) => {
  const cookieStore = await cookies();
  cookieStore.set(PUSH_SUBSCRIPTION_COOKIE, subscriptionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
};

/** このブラウザの届け先を忘れる。 */
export const forgetPushSubscriptionId = async () => {
  const cookieStore = await cookies();
  cookieStore.set(PUSH_SUBSCRIPTION_COOKIE, '', { path: '/', maxAge: 0 });
};
