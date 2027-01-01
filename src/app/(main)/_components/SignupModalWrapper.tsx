'use client';

import { usePathname, useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { SignupModal } from '@/components/blocks/SignupModal';
import { useAuth } from '@/context';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { RegisteredUser } from '@/components/blocks/SignupModal';

export const SignupModalWrapper = () => {
  const { signupAccount, setUser, clearUser } = useAuth();
  const openAuthPrompt = useAuthPrompt();
  const { addMessage } = useSystemMessageActions();
  const router = useRouter();
  const pathname = usePathname();

  const handleComplete = (registeredUser: RegisteredUser | null) => {
    if (signupAccount && !isNil(registeredUser)) {
      setUser({
        ...registeredUser,
        discordId: signupAccount.discordId,
        avatar: signupAccount.avatarUrl,
        role: 'MEMBER',
      });
    }
    addMessage('success', '登録が完了しました！');
    // 戻ったページと共通レイアウトは登録前の内容で描かれているので、登録後の内容を取り直す
    router.refresh();
  };

  const handleLeave = () => {
    clearUser();
    openAuthPrompt({});
    router.refresh();
  };

  if (isNil(signupAccount)) return null;
  // 登録の画面から新しいタブで開くので、登録の前でも読めるようにする
  if (pathname === '/privacy' || pathname === '/terms') return null;

  return (
    <SignupModal
      isOpen={true}
      provider={signupAccount.provider}
      accountName={signupAccount.accountName}
      defaultUserName={signupAccount.userName}
      defaultNickname={signupAccount.displayName}
      {...(signupAccount.avatarUrl && { avatarUrl: signupAccount.avatarUrl })}
      onComplete={handleComplete}
      onLeave={handleLeave}
    />
  );
};
