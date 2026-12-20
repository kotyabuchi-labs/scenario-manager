import { getCloudflareContext } from '@opennextjs/cloudflare';
import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';

/** wrangler.jsonc の ratelimits の simple.period と同じ値にする */
export const REQUEST_RATE_LIMIT_PERIOD_SECONDS = 60;

type CloudflareEnv = { REQUEST_RATE_LIMITER?: RateLimit };

/**
 * 同じ IP からの過剰なアクセスなら 429 の応答を返し、通してよければ null を返す。
 * Cloudflare の外（next dev・next start）では接続元の IP のヘッダーが無いので、何もしない。
 */
export const limitRequest = async (
  request: NextRequest,
): Promise<NextResponse | null> => {
  const clientIp = request.headers.get('cf-connecting-ip');
  if (isNil(clientIp)) return null;
  const limiter = (getCloudflareContext().env as CloudflareEnv)
    .REQUEST_RATE_LIMITER;
  if (isNil(limiter)) return null;

  // 制限の仕組みの不調でサイト全体を止めないよう、失敗したら通す。
  const outcome = await limiter.limit({ key: clientIp }).catch((error) => {
    getAppLogger(['app', 'rate-limit'])
      .warn`レート制限の確認に失敗したため通しました: ${error}`;
    return null;
  });
  if (isNil(outcome) || outcome.success) return null;

  return new NextResponse(
    'アクセスが集中しています。しばらく待ってからもう一度お試しください。',
    {
      status: 429,
      headers: { 'Retry-After': String(REQUEST_RATE_LIMIT_PERIOD_SECONDS) },
    },
  );
};
