'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { createClient } from '@/lib/supabase/server';

export const logout = async () => {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  try {
    cookieStore.delete(DISCORD_LOGIN_MARKER_NAME);
  } catch {
    // /logout を直接開いたときは画面の描画中で、Cookie を書き換えられない。
    // 目印は、残っても本人がログインしている間しか使われない
  }
  redirect('/');
};
