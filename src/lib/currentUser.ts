import { resolveCurrentAppUserIdByAuthUid } from '@/db/helpers';
import { createClient } from '@/lib/supabase/server';

/**
 * ログイン中のアプリの利用者 ID。未ログイン、または利用者を引けなければ null。
 * 途中の失敗（クライアントの作成や認証の問い合わせ）は投げたままにする。握りつぶすかは呼ぶ側が決める。
 */
export const getCurrentUserId = async (): Promise<string | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const result = await resolveCurrentAppUserIdByAuthUid(supabase, user.id);
  return result.success ? result.data : null;
};
