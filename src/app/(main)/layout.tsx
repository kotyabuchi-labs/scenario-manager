import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import { MainLayoutContent } from './_components/MainLayoutContent/MainLayoutContent';

import { logout } from '@/app/(auth)/logout/actions';
import { AuthProvider } from '@/context';
import { selectCurrentUser } from '@/db/helpers';
import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getAppLogger } from '@/lib/logger';
import { getDiscordAccountIdFromAuthUser } from '@/lib/supabase/discordAuth';
import { createClient } from '@/lib/supabase/server';

import type { PropsWithChildren } from 'react';
import type { AuthUser, DiscordMeta } from '@/context';

const logger = getAppLogger(['app', 'auth']);

export default async function MainLayout({ children }: PropsWithChildren) {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  let initialUser: AuthUser | null = null;
  let initialDiscordMeta: DiscordMeta | null = null;
  let needsDiscordDmAnswer = false;

  if (authUser) {
    const { data: dbUser, error } = await selectCurrentUser(supabase)
      .select(
        'user_id, discord_account_id, nickname, image, role, discord_dm_answered_at',
      )
      .maybeSingle();

    if (dbUser) {
      initialUser = {
        userId: dbUser.user_id,
        discordId: dbUser.discord_account_id,
        nickname: dbUser.nickname,
        avatar: dbUser.image,
        role: dbUser.role,
      };
      const cookieStore = await cookies();
      needsDiscordDmAnswer =
        isNil(dbUser.discord_dm_answered_at) &&
        cookieStore.get(DISCORD_LOGIN_MARKER_NAME)?.value === authUser.id;
    } else if (!isNil(error)) {
      // 未登録と確認できていないので、初回の登録のダイアログは開かない
      logger.error`利用者情報の取得に失敗しました: ${error}`;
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
        discordDmPrompt={
          isNil(initialUser)
            ? null
            : { userId: initialUser.userId, needsAnswer: needsDiscordDmAnswer }
        }
        onLogout={logout}
      >
        {children}
      </MainLayoutContent>
    </AuthProvider>
  );
}
