import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import { AUTH_FLOW_COOKIE_NAME, parseAuthFlow } from '@/lib/authFlow';
import {
  AUTH_CHANNEL,
  AUTH_FAILED_KEY,
  AUTH_LINK_RESULT_KEY,
  type AuthOutcome,
  type AuthResult,
} from '@/lib/authResult';
import {
  AUTH_FLOW_ID_KEY,
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
} from '@/lib/authReturnTo';
import { createDiscordLoginMarker } from '@/lib/discordLoginMarker';
import { DRAFT_RETURN_TO_KEY } from '@/lib/formDraft';
import { LAST_LOGIN_PROVIDER_KEY } from '@/lib/lastLoginProvider';
import { getAppLogger } from '@/lib/logger';
import { deleteAvatar, syncDiscordAvatar } from '@/lib/storage/discordAvatar';
import { createClient } from '@/lib/supabase/server';
import { getDiscordAccount } from '@/lib/supabase/signupAccount';

import type { LoginProvider } from '@/lib/loginProvider';

/** 連携しようとしたアカウントが、もう誰かにつながっているときに Supabase が付ける印。本人につながっているときも付く */
const IDENTITY_ALREADY_EXISTS = 'identity_already_exists';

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
 * 連携している Discord の番号を、Bot と DM 通知が利用者を見つけるために写す。
 * 同じメールアドレスの Discord は認証基盤が自動で連携するので、ログインのたびにそろえる。失敗してもログインは止めない。
 */
const syncDiscordAccountId = async (supabase: SupabaseClient) => {
  const { error } = await supabase.rpc('sync_current_user_discord_account');
  if (!isNil(error))
    logger.error`Discord の番号を保存できませんでした: ${error}`;
};

/**
 * Discord・Google の同意画面で本人が取りやめたか。
 * Supabase は自分が拒否したとき（停止中の利用者など）も access_denied を使うが、error_code が付く。
 */
const isCanceled = (searchParams: URLSearchParams) =>
  searchParams.get('error') === 'access_denied' &&
  !searchParams.has('error_code');

/** 認証の結果を確かめ、ログインのたびに行う記録を済ませる。 */
const finishAuth = async (request: Request): Promise<AuthOutcome> => {
  const { searchParams } = new URL(request.url);
  if (isCanceled(searchParams)) return { type: 'canceled' };

  const code = searchParams.get('code');
  if (!code) return { type: 'error' };

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (!isNil(error)) return { type: 'error' };

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  const loggedIn = { type: 'success', redirectTo: '/home' } as const;
  // ログインはできたのに、誰かを確かめられない。登録を調べられないときと同じく画面に戻す
  if (isNil(authUser)) return { ...loggedIn, isNewUser: false };

  const discord = getDiscordAccount(authUser);
  if (!isNil(discord)) {
    // 画像の写し直しの失敗に左右されないよう、先に残す
    const cookieStore = await cookies();
    cookieStore.set(createDiscordLoginMarker(authUser.id, request.url));
  }

  const { data: existingUser, error: lookupError } = await selectCurrentUser(
    supabase,
  )
    .select('user_id, nickname, image')
    .maybeSingle();

  if (!isNil(existingUser)) {
    await Promise.all([
      recordLogin(supabase),
      ...(isNil(discord)
        ? []
        : [
            syncDiscordAccountId(supabase),
            refreshAvatar(supabase, existingUser, discord.avatarUrl),
          ]),
    ]);
    return {
      ...loggedIn,
      isNewUser: false,
      nickname: existingUser.nickname,
    };
  }

  // 登録済みか分からない。ログインはできているので画面に戻し、共通のヘッダーで知らせる
  if (!isNil(lookupError)) {
    logger.error`利用者情報の取得に失敗しました: ${lookupError}`;
    return { ...loggedIn, isNewUser: false };
  }

  return { ...loggedIn, isNewUser: true };
};

/** ログイン中の本人が、その方法を連携済みか。 */
const isLinkedToViewer = async (provider: LoginProvider) => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return (
    data.user?.identities?.some((identity) => identity.provider === provider) ??
    false
  );
};

/** 連携の結果を確かめる。番号や画像を写すことは、ログインと同じものを済ませる。 */
const finishLink = async (
  request: Request,
  provider: LoginProvider,
): Promise<AuthOutcome> => {
  const errorCode = new URL(request.url).searchParams.get('error_code');
  if (errorCode === IDENTITY_ALREADY_EXISTS) {
    // 別のタブで先に連携を終えていても同じ印が付く
    if (!(await isLinkedToViewer(provider))) return { type: 'conflict' };
    if (provider === 'discord')
      await syncDiscordAccountId(await createClient());
    return { type: 'linked' };
  }
  const outcome = await finishAuth(request);
  return outcome.type === 'success' ? { type: 'linked' } : outcome;
};

export const GET = async (request: Request) => {
  const cookieStore = await cookies();
  const flow = parseAuthFlow(cookieStore.get(AUTH_FLOW_COOKIE_NAME)?.value);
  cookieStore.delete(AUTH_FLOW_COOKIE_NAME);

  const outcome = isNil(flow?.linkFrom)
    ? await finishAuth(request)
    : await finishLink(request, flow.provider);
  return createPopupResponse({ ...outcome, flow });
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
  if (message.type === 'success' && message.flow) {
    try {
      window.localStorage.setItem('${LAST_LOGIN_PROVIDER_KEY}', message.flow.provider);
    } catch {
      // ストレージが利用できなければ、次の案内に「前回」が出ないだけ
    }
  }
  if (message.flow?.isPopup) {
    try {
      const channel = new BroadcastChannel('${AUTH_CHANNEL}');
      channel.postMessage(message);
      channel.close();
    } finally {
      window.close();
      // 認証先のページが元のウィンドウとのつながりを切ると、ここからは閉じられない
      window.document.querySelector('p').textContent = 'このウィンドウを閉じてください。';
    }
  } else {
    const isSuccess = message.type === 'success' || message.type === 'linked';
    let returnTo = message.redirectTo ?? '/home';
    try {
      let saved = window.sessionStorage.getItem(isSuccess ? '${AUTH_RETURN_TO_KEY}' : '${AUTH_STARTED_AT_KEY}');
      // 別のタブで戻ると戻り先が無い。書きかけの入力があれば、その画面へ戻す
      if (!saved && isSuccess) saved = window.localStorage.getItem('${DRAFT_RETURN_TO_KEY}');
      window.sessionStorage.removeItem('${AUTH_RETURN_TO_KEY}');
      window.sessionStorage.removeItem('${AUTH_STARTED_AT_KEY}');
      window.sessionStorage.removeItem('${AUTH_FLOW_ID_KEY}');
      if (message.flow?.linkFrom) window.sessionStorage.setItem('${AUTH_LINK_RESULT_KEY}', JSON.stringify(message));
      else if (message.type === 'error') window.sessionStorage.setItem('${AUTH_FAILED_KEY}', '1');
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
