import { isNil } from 'ramda';

import { MainLayoutContent } from './_components/MainLayoutContent/MainLayoutContent';
import { getMainLayoutViewModel } from './viewModel';

import { AuthProvider } from '@/context';

import type { PropsWithChildren } from 'react';

export default async function MainLayout({ children }: PropsWithChildren) {
  const { user, signupAccount, isUnavailable, needsDiscordDmAnswer } =
    await getMainLayoutViewModel();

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
