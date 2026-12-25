import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';

import { isAuthUnavailable } from '@/lib/authError';

export const updateSession = async (request: NextRequest) => {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          supabaseResponse = NextResponse.next({
            request,
          });
          for (const { name, value, options } of cookiesToSet) {
            supabaseResponse.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // セッション更新（重要：必ず呼び出す）
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // 未ログインのホームはランディングが代わりになる。
  // ほかのログインが必要な画面は、各ページで LoginRequired を出してその場でログインを促す。
  const isHomeRoute = request.nextUrl.pathname.startsWith('/home');

  // 未ログインと確認できた人だけをランディングへ移す。確認できなければホームに知らせを出す
  if (!user && !isAuthUnavailable(error) && isHomeRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
};
