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

  // 開いている画面での操作（Server Action）でログインが切れたと分かったとき、Cookie を消す応答を付けると、
  // Next が画面を描き直してログインの案内に替え、入力中のフォームが消える。
  // 操作には未ログインとして伝え、ブラウザーの Cookie は次に画面を開いたときに消す。
  // Hono の API の応答では Next が描き直さないので、ここで分けなくてよい。
  const isServerAction = request.headers.has('next-action');
  if (isServerAction && !user && !isAuthUnavailable(error)) {
    return NextResponse.next({ request });
  }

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
