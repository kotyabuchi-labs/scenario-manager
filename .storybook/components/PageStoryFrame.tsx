import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { MainLayoutContent } from '../../src/app/(main)/_components/MainLayoutContent/MainLayoutContent';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';

import type { PropsWithChildren } from 'react';
import type { AuthUser } from '@/context';

export const pageStoryUser: AuthUser = {
  userId: '01HKEEPER00000000000000001',
  discordId: '100000000',
  nickname: 'GM太郎',
  avatar: '/storybook/avatar-haruka.jpg',
  role: 'MEMBER',
};

/** RootLayoutとMainLayoutが提供する枠・状態を、アカウント不要で再現する。 */
export const PageStoryFrame = ({
  children,
  user = pageStoryUser,
  searchParams = '',
}: PropsWithChildren<{ user?: AuthUser | null; searchParams?: string }>) => (
  <JotaiProvider>
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <AuthProvider initialUser={user}>
        <SystemMessage />
        <MainLayoutContent
          isAuthenticated={Boolean(user)}
          discordDmPrompt={null}
          onLogout={async () => {}}
        >
          {children}
        </MainLayoutContent>
      </AuthProvider>
    </NuqsTestingAdapter>
  </JotaiProvider>
);
