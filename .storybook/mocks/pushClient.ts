/** ブラウザと端末の見分けを確かめるための userAgent */
export const PUSH_USER_AGENTS = {
  chrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  firefox:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
} as const;

type PushClientMock = {
  userAgent?: string;
  isStandalone?: boolean;
  /** 通知の許可。null なら、通知を受け取る仕組みの無いブラウザにする */
  permission?: NotificationPermission | null;
  /** 許可の小窓への答え。省くと許可する */
  requestPermission?: () => Promise<NotificationPermission>;
  /** ブラウザに、もう登録があるか */
  isSubscribed?: boolean;
  /** ブラウザへの登録が失敗するか */
  subscribeFails?: boolean;
};

const ENDPOINT = 'https://push.example.test/subscription';

/** 使っているブラウザの通知の仕組みを差し替える。戻り値で、許可を変える・登録の有無を見る・元に戻す。 */
export const mockPushClient = ({
  userAgent = PUSH_USER_AGENTS.chrome,
  isStandalone = false,
  permission: initialPermission = 'default',
  requestPermission = async () => 'granted',
  isSubscribed = false,
  subscribeFails = false,
}: PushClientMock = {}) => {
  let permission = initialPermission;
  const status = new EventTarget();
  const changePermission = (next: NotificationPermission) => {
    permission = next;
    status.dispatchEvent(new Event('change'));
  };

  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({
      endpoint: ENDPOINT,
      keys: { p256dh: 'BPublicKeyOfThisBrowser', auth: 'authSecret' },
    }),
    unsubscribe: async () => {
      current = null;
      return true;
    },
  };
  let current: typeof subscription | null = isSubscribed ? subscription : null;
  const pushManager = {
    getSubscription: async () => current,
    subscribe: async () => {
      if (subscribeFails) throw new DOMException('失敗', 'AbortError');
      current = subscription;
      return subscription;
    },
  };
  const registration = { pushManager };
  const hasPush = permission !== null;

  const replacements: [object, string, unknown][] = [
    [navigator, 'userAgent', userAgent],
    [navigator, 'maxTouchPoints', 0],
    [navigator, 'standalone', isStandalone],
    [navigator, 'permissions', { query: async () => status }],
    [
      navigator,
      'serviceWorker',
      Object.assign(new EventTarget(), {
        register: async () => registration,
        getRegistration: async () => registration,
        ready: Promise.resolve(registration),
        // 画面の外枠（PushMessageListener）が、届いた知らせの受け取りを始める
        startMessages: () => {},
      }),
    ],
    [window, 'PushManager', hasPush ? class {} : undefined],
    [
      window,
      'Notification',
      hasPush
        ? {
            get permission() {
              return permission;
            },
            requestPermission: async () => {
              const answer = await requestPermission();
              changePermission(answer);
              return answer;
            },
          }
        : undefined,
    ],
  ];
  const originals = replacements.map(
    ([target, name]) =>
      [target, name, Object.getOwnPropertyDescriptor(target, name)] as const,
  );
  for (const [target, name, value] of replacements)
    Object.defineProperty(target, name, { configurable: true, value });

  return {
    changePermission,
    isSubscribed: () => current !== null,
    restore: () => {
      for (const [target, name, original] of originals) {
        if (original) Object.defineProperty(target, name, original);
        else Reflect.deleteProperty(target, name);
      }
    },
  };
};
