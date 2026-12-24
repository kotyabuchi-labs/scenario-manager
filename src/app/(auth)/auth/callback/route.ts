import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import { createDiscordLoginMarker } from '@/lib/discordLoginMarker';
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

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url);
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

        const discordMeta = {
          avatarUrl: authUser.user_metadata?.avatar_url ?? undefined,
          userName:
            authUser.user_metadata?.user_name ??
            authUser.user_metadata?.preferred_username ??
            undefined,
          displayName:
            authUser.user_metadata?.full_name ??
            authUser.user_metadata?.name ??
            undefined,
        };

        if (existingUser) {
          await Promise.all([
            recordLogin(supabase),
            refreshAvatar(
              supabase,
              existingUser,
              discordMeta.avatarUrl ?? null,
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
          discordMeta,
        });
      }
    }
  }

  return createPopupResponse({
    type: 'error',
    message: '認証に失敗しました。もう一度お試しください。',
  });
};

type DiscordMeta = {
  avatarUrl?: string;
  userName?: string;
  displayName?: string;
};

type AuthMessage =
  | {
      type: 'success';
      redirectTo: string;
      isNewUser: boolean;
      nickname?: string;
      discordMeta?: DiscordMeta;
    }
  | { type: 'error'; message: string };

const createPopupResponse = (message: AuthMessage) => {
  const serializedMessage = JSON.stringify(message).replaceAll('<', '\\u003c');
  const serializedBackslash = JSON.stringify('\\');
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>認証中...</title></head>
<body>
<p>認証処理中です。このウィンドウは自動的に閉じます。</p>
<script>
  const message = ${serializedMessage};
  if (window.name === 'discord-auth') {
    try {
      const channel = new BroadcastChannel('auth');
      channel.postMessage(message);
      channel.close();
    } finally {
      window.close();
    }
  } else {
    let returnTo = message.type === 'success' ? message.redirectTo : '/scenarios';
    try {
      const key = 'scenario-manager:auth-return-to';
      const saved = window.sessionStorage.getItem(key);
      window.sessionStorage.removeItem(key);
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
