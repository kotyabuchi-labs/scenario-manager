/**
 * この端末で、Discord を連携した本人がログインしたことの目印（Cookie）。
 *
 * 公開の時点ですでにログインしていた人には目印が無いので、DM 通知の確認は次のログインのあとに出る。
 * 書き換えても、本人の画面に確認を出すか・出さないかが変わるだけなので、署名はしない。
 */
export const DISCORD_LOGIN_MARKER_NAME = 'discord-login';

/** Supabase の認証 Cookie と同じ長さの期限。回答せずにブラウザーを閉じても、次に開いたときに確認を出せる。 */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/** ログインした本人の Auth ID を入れた、目印の Cookie を組み立てる。 */
export const createDiscordLoginMarker = (
  authUserId: string,
  requestUrl: string,
) => ({
  name: DISCORD_LOGIN_MARKER_NAME,
  value: authUserId,
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: new URL(requestUrl).protocol === 'https:',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
});
