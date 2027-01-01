import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { MainLayoutContent } from '../../src/app/(main)/_components/MainLayoutContent/MainLayoutContent';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';

import type { ComponentProps, PropsWithChildren } from 'react';
import type { AuthUser, SignupAccount } from '@/context';

export const pageStoryUser: AuthUser = {
  userId: '01HKEEPER00000000000000001',
  userName: 'gm_taro',
  discordId: '100000000',
  nickname: 'GM太郎',
  avatar: '/storybook/avatar-haruka.jpg',
  role: 'MEMBER',
};

type PageStoryFrameProps = PropsWithChildren<{
  user?: AuthUser | null;
  /** 認証を終えて、まだ登録していない人のアカウント */
  signupAccount?: SignupAccount | null;
  /** 利用者を確認できなかったか */
  isUnavailable?: boolean;
  discordDmPrompt?: ComponentProps<typeof MainLayoutContent>['discordDmPrompt'];
  searchParams?: string;
}>;

/** RootLayoutとMainLayoutが提供する枠・状態を、アカウント不要で再現する。 */
export const PageStoryFrame = ({
  children,
  user = pageStoryUser,
  signupAccount = null,
  isUnavailable = false,
  discordDmPrompt = null,
  searchParams = '',
}: PageStoryFrameProps) => (
  <JotaiProvider>
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <AuthProvider
        initialUser={user}
        initialSignupAccount={signupAccount}
        initialIsUnavailable={isUnavailable}
      >
        <SystemMessage />
        <MainLayoutContent
          isAuthenticated={Boolean(user)}
          discordDmPrompt={discordDmPrompt}
        >
          {children}
        </MainLayoutContent>
      </AuthProvider>
    </NuqsTestingAdapter>
  </JotaiProvider>
);
