import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { MainLayoutContent } from './_components/MainLayoutContent/MainLayoutContent';

import { AuthProvider } from '@/context';
import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getOwnProfile } from '@/lib/ownProfile';
import { getSignupAccount } from '@/lib/supabase/signupAccount';

import type { PropsWithChildren } from 'react';
import type { AuthUser } from '@/context';

export default async function MainLayout({ children }: PropsWithChildren) {
  const profile = await getOwnProfile();

  let initialUser: AuthUser | null = null;
  let needsDiscordDmAnswer = false;

  if (profile.status === 'registered') {
    const { user, authUser } = profile;
    initialUser = {
      userId: user.userId,
      userName: user.userName,
      discordId: user.discordAccountId,
      nickname: user.nickname,
      avatar: user.image,
      role: user.role,
    };
    const cookieStore = await cookies();
    needsDiscordDmAnswer =
      // 連携していない人には送れないので、連携してから尋ねる
      !isNil(user.discordAccountId) &&
      isNil(user.discordDmAnsweredAt) &&
      cookieStore.get(DISCORD_LOGIN_MARKER_NAME)?.value === authUser.id;
  }

  return (
    <AuthProvider
      initialUser={initialUser}
      initialSignupAccount={
        profile.status === 'unregistered'
          ? getSignupAccount(profile.authUser)
          : null
      }
      // 未登録と確認できていないので、初回の登録のダイアログは開かない
      initialIsUnavailable={profile.status === 'unavailable'}
    >
      <MainLayoutContent
        isAuthenticated={Boolean(initialUser)}
        discordDmPrompt={
          isNil(initialUser)
            ? null
            : { userId: initialUser.userId, needsAnswer: needsDiscordDmAnswer }
        }
      >
        {children}
      </MainLayoutContent>
    </AuthProvider>
  );
}
