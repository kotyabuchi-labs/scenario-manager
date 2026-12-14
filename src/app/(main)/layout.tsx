import { MainLayoutContent } from './_components/MainLayoutContent/MainLayoutContent';

import { logout } from '@/app/(auth)/logout/actions';
import { AuthProvider } from '@/context';
import { getDiscordAccountIdFromAuthUser } from '@/lib/supabase/discordAuth';
import { createClient } from '@/lib/supabase/server';

import type { PropsWithChildren } from 'react';
import type { AuthUser, DiscordMeta } from '@/context';

export default async function MainLayout({ children }: PropsWithChildren) {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  let initialUser: AuthUser | null = null;
  let initialDiscordMeta: DiscordMeta | null = null;

  if (authUser) {
    const { data: dbUser } = await supabase
      .from('users')
      .select('user_id, discord_account_id, nickname, image, role')
      .eq('auth_user_id', authUser.id)
      .maybeSingle();

    if (dbUser) {
      initialUser = {
        userId: dbUser.user_id,
        discordId: dbUser.discord_account_id,
        nickname: dbUser.nickname,
        avatar: dbUser.image,
        role: dbUser.role,
      };
    } else {
      initialDiscordMeta = {
        discordId: getDiscordAccountIdFromAuthUser(authUser) ?? authUser.id,
        avatarUrl: authUser.user_metadata?.avatar_url ?? null,
        userName: authUser.user_metadata?.full_name ?? null,
        displayName:
          authUser.user_metadata?.custom_claims?.global_name ??
          authUser.user_metadata?.full_name ??
          null,
      };
    }
  }

  return (
    <AuthProvider
      initialUser={initialUser}
      initialDiscordMeta={initialDiscordMeta}
    >
      <MainLayoutContent
        isAuthenticated={Boolean(initialUser)}
        onLogout={logout}
      >
        {children}
      </MainLayoutContent>
    </AuthProvider>
  );
}
