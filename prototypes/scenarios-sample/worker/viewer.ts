import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import { isAuthUnavailable } from '@/lib/authError';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { getSignupAccount } from '@/lib/supabase/signupAccount';

import type { AuthUser, SignupAccount } from '@/context';

const logger = getAppLogger(['app', 'auth']);

export type Viewer = {
  user: AuthUser | null;
  signupAccount: SignupAccount | null;
  isUnavailable: boolean;
};

const viewerOf = (viewer: Partial<Viewer>): Viewer => ({
  user: null,
  signupAccount: null,
  isUnavailable: false,
  ...viewer,
});

/** 外枠に出す利用者。今の `src/app/(main)/layout.tsx` が描画の中でしている読み取りを、API にしたもの */
export const getViewer = async (): Promise<Viewer> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (isAuthUnavailable(authError)) {
    logger.error`認証の問い合わせに失敗しました: ${authError}`;
    return viewerOf({ isUnavailable: true });
  }
  if (isNil(authUser)) return viewerOf({});

  const { data, error } = await selectCurrentUser(supabase)
    .select('user_id, user_name, discord_account_id, nickname, image, role')
    .maybeSingle();
  if (!isNil(error)) {
    // 未登録と確認できていないので、初回の登録のダイアログは開かない
    logger.error`利用者情報の取得に失敗しました: ${error}`;
    return viewerOf({ isUnavailable: true });
  }
  if (isNil(data))
    return viewerOf({ signupAccount: getSignupAccount(authUser) });
  return viewerOf({
    user: {
      userId: data.user_id,
      userName: data.user_name,
      discordId: data.discord_account_id,
      nickname: data.nickname,
      avatar: data.image,
      role: data.role,
    },
  });
};
