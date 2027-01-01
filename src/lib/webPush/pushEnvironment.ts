import { isNil } from 'ramda';

/** ブロックされた通知を許可し直す場所。ブラウザと端末で違う。 */
type PushUnblockPlace =
  | 'address-bar'
  | 'safari'
  | 'android-browser'
  | 'android-app'
  | 'ios-app';

type PushEnvironment = {
  /** スイッチで切り替わる対象。PC はブラウザごと、スマホとタブレットは端末と呼ぶ */
  target: 'browser' | 'device';
  /**
   * unsupported: 受け取る仕組みが無い / not-added: iPhone・iPad でホーム画面に追加していない
   * blocked: 通知がブロックされている / ready: オンにできる
   */
  availability: 'unsupported' | 'not-added' | 'blocked' | 'ready';
  unblockPlace: PushUnblockPlace;
};

type PushClient = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  /** ホーム画面に追加したアプリとして開いているか */
  isStandalone: boolean;
  /** 通知の許可。通知を受け取る仕組みが無ければ null */
  permission: NotificationPermission | null;
};

// iPad の Safari は、既定で Mac と同じ userAgent を名乗る（maxTouchPoints の無い public/sw.js には別の見分け方がある）
const isIos = ({ userAgent, maxTouchPoints }: PushClient) =>
  /iPhone|iPad|iPod/.test(userAgent) ||
  (userAgent.includes('Macintosh') && maxTouchPoints > 1);

const findUnblockPlace = (client: PushClient): PushUnblockPlace => {
  const { userAgent, isStandalone } = client;
  if (isIos(client)) return 'ios-app';
  if (userAgent.includes('Android'))
    return isStandalone ? 'android-app' : 'android-browser';
  const isSafari =
    userAgent.includes('Safari/') && !/Chrome\/|Chromium\//.test(userAgent);
  return isSafari ? 'safari' : 'address-bar';
};

const findAvailability = (
  client: PushClient,
): PushEnvironment['availability'] => {
  // iOS は、ホーム画面から開くまで受け取る仕組みそのものを隠すので、非対応より先に見分ける
  if (isIos(client) && !client.isStandalone) return 'not-added';
  if (isNil(client.permission)) return 'unsupported';
  return client.permission === 'denied' ? 'blocked' : 'ready';
};

/** 使っているブラウザと端末で、プッシュ通知をどこまで使えるかを見分ける。 */
export const describePushEnvironment = (
  client: PushClient,
): PushEnvironment => ({
  target:
    isIos(client) || client.userAgent.includes('Android')
      ? 'device'
      : 'browser',
  availability: findAvailability(client),
  unblockPlace: findUnblockPlace(client),
});

export type { PushClient, PushEnvironment, PushUnblockPlace };
