import { NextResponse } from 'next/server';

import { limitRequest } from '@/lib/requestRateLimit';
import { AVATAR_PATH_PREFIX } from '@/lib/storage/discordAvatarRules';
import { updateSession } from '@/lib/supabase/middleware';

import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  // 描画や Supabase への問い合わせより前に、同じ IP からの過剰なアクセスを止める。
  const limited = await limitRequest(request);
  if (limited) return limited;

  // アイコンは誰にでも同じ応答を長く使い回させるため、認証の Cookie を付けない。
  if (request.nextUrl.pathname.startsWith(AVATAR_PATH_PREFIX)) {
    return NextResponse.next();
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * 以下を除くすべてのリクエストパスにマッチ:
     * - _next/static (静的ファイル)
     * - _next/image (画像最適化)
     * - favicon.ico (ファビコン)
     * 画像を返す API も通すため、拡張子では除かない。
     * public のファイルは、本番では Worker より前に配信されるのでここに来ない。
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
