'use server';

import { redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { err, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'auth']);

/** ログアウトしてトップへ移る。戻り値があるのは失敗したときだけ。 */
export const logout = async (): Promise<Result<void, null>> => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (!isNil(error)) {
    logger.error`ログアウトに失敗しました: ${error}`;
    return err(null);
  }
  redirect('/');
};
