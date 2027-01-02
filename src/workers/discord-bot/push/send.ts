import { buildPushPayload } from '@block65/webcrypto-web-push';

import { MINUTE_MS } from '../notifications/constants';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';
import { VAPID_PUBLIC_KEY } from '@/lib/webPush/vapidPublicKey';

import type { DiscordBotEnv } from '../env';
import type { PushMessage } from './message';
import type { PushDelivery } from './repository';

const SEND_TIMEOUT_MS = 10_000;
/** 配信サービスが待ち時間を示さないときに、送り直すまで空ける時間 */
const RETRY_DELAY_MS = 5 * MINUTE_MS;
/** 配信サービスの示す待ち時間のうち、従う長さの上限 */
const MAX_RETRY_DELAY_MS = 60 * MINUTE_MS;

type PushTarget = Pick<
  PushDelivery,
  'endpoint' | 'p256dh' | 'auth' | 'expires_at'
>;

/** 配信サービスに渡した結果 */
type PushOutcome =
  | { status: 'sent' }
  /** 届け先が無効になっている */
  | { status: 'gone' }
  /** 受け取られていないことが確かで、retryAt から送り直せる */
  | { status: 'retry'; retryAt: Date }
  /** 送り直しても届かない */
  | { status: 'rejected'; code: number }
  /** 鍵が合わず暗号化できなかった。配信サービスには何も渡していない */
  | { status: 'unencrypted'; reason: unknown; retryAt: Date };

/** Retry-After（秒）に従う。日時の形や、読めない値は既定の時間にする */
const retryDelayOf = (response: Response): number => {
  const seconds = Number(response.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)
    : RETRY_DELAY_MS;
};

/**
 * 1つのブラウザに暗号化して送る。通信が切れたとき（届いたか分からないとき）は例外のままにする。
 * endpoint と鍵は、知っている人が送信先として使えるので、ログにも例外の文にも載せない
 */
export const sendPush = async (
  env: DiscordBotEnv,
  { endpoint, p256dh, auth, expires_at }: PushTarget,
  message: PushMessage,
  now: Date = new Date(),
): Promise<PushOutcome> => {
  const remainingMs = parseTimestamp(expires_at).getTime() - now.getTime();
  let payload: Awaited<ReturnType<typeof buildPushPayload>>;
  try {
    payload = await buildPushPayload(
      {
        data: message,
        options: {
          // 0 を渡すと、ライブラリが60秒にしてしまう
          ttl: Math.max(1, Math.floor(remainingMs / 1000)),
          // 眠っている Android にもすぐ届ける
          urgency: 'high',
        },
      },
      { endpoint, expirationTime: null, keys: { p256dh, auth } },
      {
        subject: env.APP_BASE_URL,
        publicKey: VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      },
    );
  } catch (reason) {
    // 登録した秘密鍵の間違いなら、直したあとに届く。届け先の鍵が壊れているなら、期限まで繰り返して終わる
    return {
      status: 'unencrypted',
      reason,
      retryAt: fromEpochMs(now.getTime() + MAX_RETRY_DELAY_MS),
    };
  }
  const response = await fetch(endpoint, {
    ...payload,
    redirect: 'manual',
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  // 中身は使わない。読まずに閉じて、接続を空ける
  await response.body?.cancel();
  const { status } = response;
  if (response.ok) return { status: 'sent' };
  if (status === 404 || status === 410) return { status: 'gone' };
  if (status === 429 || status >= 500) {
    return {
      status: 'retry',
      retryAt: fromEpochMs(now.getTime() + retryDelayOf(response)),
    };
  }
  return { status: 'rejected', code: status };
};

export type { PushOutcome };
