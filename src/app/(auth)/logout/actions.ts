'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { err, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';

const logger = getAppLogger(['app', 'auth']);

/** ログアウトしてトップへ移る。戻り値があるのは失敗したときだけ。 */
export const logout = async (): Promise<Result<void, ActionFailure>> => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (!isNil(error)) {
    logger.error`ログアウトに失敗しました: ${error}`;
    return err({ message: 'ログアウトできませんでした' });
  }
  const cookieStore = await cookies();
  try {
    cookieStore.delete(DISCORD_LOGIN_MARKER_NAME);
  } catch {
    // /logout を直接開いたときは画面の描画中で、Cookie を書き換えられない。
    // 目印は、残っても本人がログインしている間しか使われない
  }
  redirect('/');
};
