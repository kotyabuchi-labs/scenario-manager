import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getOwnProfile } from '@/lib/ownProfile';
import { getSignupAccount } from '@/lib/supabase/signupAccount';

import type { AuthUser } from '@/context';
import type { SignupAccount } from '@/lib/supabase/signupAccount';

type MainLayoutViewModel = {
  user: AuthUser | null;
  signupAccount: SignupAccount | null;
  /** 未登録と確認できていないので、初回の登録のダイアログは開かない */
  isUnavailable: boolean;
  /** Discord でログインした直後で、DM の通知を受け取るかをまだ答えていない */
  needsDiscordDmAnswer: boolean;
};

/** どの画面にも出る外枠の内容。 */
export const getMainLayoutViewModel =
  async (): Promise<MainLayoutViewModel> => {
    const profile = await getOwnProfile();
    if (profile.status !== 'registered')
      return {
        user: null,
        signupAccount:
          profile.status === 'unregistered'
            ? getSignupAccount(profile.authUser)
            : null,
        isUnavailable: profile.status === 'unavailable',
        needsDiscordDmAnswer: false,
      };

    const { user, authUser } = profile;
    const cookieStore = await cookies();
    return {
      user: {
        userId: user.userId,
        userName: user.userName,
        discordId: user.discordAccountId,
        nickname: user.nickname,
        avatar: user.image,
        role: user.role,
      },
      signupAccount: null,
      isUnavailable: false,
      needsDiscordDmAnswer:
        // 連携していない人には送れないので、連携してから尋ねる
        !isNil(user.discordAccountId) &&
        isNil(user.discordDmAnsweredAt) &&
        cookieStore.get(DISCORD_LOGIN_MARKER_NAME)?.value === authUser.id,
    };
  };
