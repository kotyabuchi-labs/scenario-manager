import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import {
  AUTH_CHANNEL,
  AUTH_FAILED_KEY,
  type AuthResult,
} from '@/lib/authResult';
import { AUTH_RETURN_TO_KEY, AUTH_STARTED_AT_KEY } from '@/lib/authReturnTo';
import { createDiscordLoginMarker } from '@/lib/discordLoginMarker';
import { DRAFT_RETURN_TO_KEY } from '@/lib/formDraft';
import { getAppLogger } from '@/lib/logger';
import { deleteAvatar, syncDiscordAvatar } from '@/lib/storage/discordAvatar';
import { createClient } from '@/lib/supabase/server';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const logger = getAppLogger(['app', 'auth']);

/**
 * ログインのたびに、Discord のアイコンが変わっていれば R2 に写して users.image を差し替える。
 * 失敗してもログインは止めず、前の画像のままにする。
 */
const refreshAvatar = async (
  supabase: SupabaseClient,
  user: { user_id: string; image: string | null },
  discordAvatarUrl: string | null,
) => {
  const synced = await syncDiscordAvatar({
    userId: user.user_id,
    discordAvatarUrl,
    currentImage: user.image,
  });
  if (!synced.success || synced.data === user.image) return;

  const { error } = await supabase
    .from('users')
    .update({ image: synced.data, updated_at: new Date().toISOString() })
    .eq('user_id', user.user_id);
  if (!isNil(error)) {
    logger.error`アイコンを更新できませんでした: ${error}`;
    // 書き込めなかった新しい画像は使われないので消す
    if (!isNil(synced.data)) await deleteAvatar(synced.data, user.user_id);
    return;
  }
  if (!isNil(user.image)) await deleteAvatar(user.image, user.user_id);
};

/** 最終ログインを記録する。失敗してもログインは止めない。 */
const recordLogin = async (supabase: SupabaseClient) => {
  const { error } = await supabase.rpc('record_current_user_login');
  if (!isNil(error)) logger.error`最終ログインを記録できませんでした: ${error}`;
};

/**
 * Discord の同意画面で本人が取りやめたか。
 * Supabase は自分が拒否したとき（停止中の利用者など）も access_denied を使うが、error_code が付く。
 */
const isCanceled = (searchParams: URLSearchParams) =>
  searchParams.get('error') === 'access_denied' &&
  !searchParams.has('error_code');

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url);
  if (isCanceled(searchParams))
    return createPopupResponse({ type: 'canceled' });

  const code = searchParams.get('code');

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (authUser) {
        // 画像の写し直しの失敗に左右されないよう、先に残す
        const cookieStore = await cookies();
        cookieStore.set(createDiscordLoginMarker(authUser.id, request.url));

        const { data: existingUser, error: lookupError } =
          await selectCurrentUser(supabase)
            .select('user_id, nickname, image')
            .maybeSingle();

        if (existingUser) {
          await Promise.all([
            recordLogin(supabase),
            refreshAvatar(
              supabase,
              existingUser,
              authUser.user_metadata?.avatar_url ?? null,
            ),
          ]);
          return createPopupResponse({
            type: 'success',
            redirectTo: '/home',
            isNewUser: false,
            nickname: existingUser.nickname,
          });
        }

        // 登録済みか分からない。ログインはできているので画面に戻し、共通のヘッダーで知らせる
        if (!isNil(lookupError)) {
          logger.error`利用者情報の取得に失敗しました: ${lookupError}`;
          return createPopupResponse({
            type: 'success',
            redirectTo: '/home',
            isNewUser: false,
          });
        }

        return createPopupResponse({
          type: 'success',
          redirectTo: '/home',
          isNewUser: true,
        });
      }

      // ログインはできたのに、誰かを確かめられない。登録を調べられないときと同じく画面に戻す
      return createPopupResponse({
        type: 'success',
        redirectTo: '/home',
        isNewUser: false,
      });
    }
  }

  return createPopupResponse({ type: 'error' });
};

const createPopupResponse = (message: AuthResult) => {
  const serializedMessage = JSON.stringify(message).replaceAll('<', '\\u003c');
  const serializedBackslash = JSON.stringify('\\');
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>認証中...</title></head>
<body>
<p>認証処理中です。</p>
<script>
  const message = ${serializedMessage};
  if (window.name === 'discord-auth') {
    try {
      const channel = new BroadcastChannel('${AUTH_CHANNEL}');
      channel.postMessage(message);
      channel.close();
    } finally {
      window.close();
    }
  } else {
    const isSuccess = message.type === 'success';
    let returnTo = isSuccess ? message.redirectTo : '/home';
    try {
      let saved = window.sessionStorage.getItem(isSuccess ? '${AUTH_RETURN_TO_KEY}' : '${AUTH_STARTED_AT_KEY}');
      // 別のタブで戻ると戻り先が無い。書きかけの入力があれば、その画面へ戻す
      if (!saved && isSuccess) saved = window.localStorage.getItem('${DRAFT_RETURN_TO_KEY}');
      window.sessionStorage.removeItem('${AUTH_RETURN_TO_KEY}');
      window.sessionStorage.removeItem('${AUTH_STARTED_AT_KEY}');
      if (message.type === 'error') window.sessionStorage.setItem('${AUTH_FAILED_KEY}', '1');
      if (saved && saved.startsWith('/') && !saved.startsWith('//') && !saved.includes(${serializedBackslash}) && !saved.startsWith('/auth/')) {
        returnTo = saved;
      }
    } catch {
      // ストレージが利用できない場合は既定の行き先に戻る。
    }
    window.location.replace(returnTo);
  }
</script>
</body>
</html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
};
