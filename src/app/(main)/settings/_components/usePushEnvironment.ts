import { useSyncExternalStore } from 'react';
import { isNil } from 'ramda';

import {
  describePushEnvironment,
  type PushEnvironment,
} from '@/lib/webPush/pushEnvironment';

const NO_PUSH = 'none';

/** 許可の変化を拾う。知らせてくれないブラウザもあるので、画面に戻ったときにも読み直す。 */
const subscribe = (onChange: () => void) => {
  const listening = new AbortController();
  const { signal } = listening;
  document.addEventListener('visibilitychange', onChange, { signal });
  window.addEventListener('focus', onChange, { signal });
  navigator.permissions?.query({ name: 'notifications' }).then(
    (status) => status.addEventListener('change', onChange, { signal }),
    () => undefined,
  );
  return () => listening.abort();
};

const readPermission = () =>
  'serviceWorker' in navigator &&
  !isNil(window.PushManager) &&
  !isNil(window.Notification)
    ? Notification.permission
    : NO_PUSH;

type PushState = PushEnvironment & { isAllowed: boolean };

/** 使っているブラウザでプッシュ通知を使えるか。サーバーでは分からないので、画面に出るまでは null */
export const usePushEnvironment = (): PushState | null => {
  const permission = useSyncExternalStore(
    subscribe,
    readPermission,
    () => null,
  );
  if (isNil(permission)) return null;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true);
  return {
    ...describePushEnvironment({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      isStandalone,
      permission: permission === NO_PUSH ? null : permission,
    }),
    isAllowed: permission === 'granted',
  };
};
