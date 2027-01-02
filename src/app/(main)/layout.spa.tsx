import { useSuspenseQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { MainLayoutContent } from './_components/MainLayoutContent/MainLayoutContent';
import { mainLayoutQuery } from './mainLayoutQuery';

import { AuthProvider } from '@/context';

import type { PropsWithChildren } from 'react';

export const queries = () => [mainLayoutQuery];

export default function MainLayout({ children }: PropsWithChildren) {
  const {
    data: { user, signupAccount, isUnavailable, needsDiscordDmAnswer },
  } = useSuspenseQuery(mainLayoutQuery);

  return (
    <AuthProvider
      initialUser={user}
      initialSignupAccount={signupAccount}
      initialIsUnavailable={isUnavailable}
    >
      <MainLayoutContent
        isAuthenticated={!isNil(user)}
        discordDmPrompt={
          isNil(user)
            ? null
            : { userId: user.userId, needsAnswer: needsDiscordDmAnswer }
        }
      >
        {children}
      </MainLayoutContent>
    </AuthProvider>
  );
}
