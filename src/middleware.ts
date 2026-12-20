import { limitRequest } from '@/lib/requestRateLimit';
import { updateSession } from '@/lib/supabase/middleware';

import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  // 描画や Supabase への問い合わせより前に、同じ IP からの過剰なアクセスを止める。
  const limited = await limitRequest(request);
  if (limited) return limited;

  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * 以下を除くすべてのリクエストパスにマッチ:
     * - _next/static (静的ファイル)
     * - _next/image (画像最適化)
     * - favicon.ico (ファビコン)
     * - 画像ファイル
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
