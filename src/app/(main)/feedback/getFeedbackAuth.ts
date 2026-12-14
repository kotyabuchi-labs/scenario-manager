import { cache } from 'react';

import { createClient } from '@/lib/supabase/server';

/** フィードバック画面のレイアウトとページで認証チェックを共有する。 */
export const getFeedbackAuth = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { supabase, user };
});
