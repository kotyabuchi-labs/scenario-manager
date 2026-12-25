'use client';

import { usePathname, useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { SignupModal } from '@/components/blocks/SignupModal';
import { useAuth } from '@/context';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { RegisteredUser } from '@/components/blocks/SignupModal';

export const SignupModalWrapper = () => {
  const { isNewUser, discordMeta, setUser } = useAuth();
  const { addMessage } = useSystemMessageActions();
  const router = useRouter();
  const pathname = usePathname();

  const handleComplete = (registeredUser: RegisteredUser | null) => {
    if (discordMeta && !isNil(registeredUser)) {
      setUser({
        ...registeredUser,
        discordId: discordMeta.discordId,
        avatar: discordMeta.avatarUrl,
        role: 'MEMBER',
      });
    }
    addMessage('success', '登録が完了しました！');
    // 戻ったページと共通レイアウトは登録前の内容で描かれているので、登録後の内容を取り直す
    router.refresh();
  };

  if (!isNewUser || !discordMeta) return null;
  // 登録の画面から新しいタブで開くので、登録の前でも読めるようにする
  if (pathname === '/privacy' || pathname === '/terms') return null;

  return (
    <SignupModal
      isOpen={true}
      defaultUserName={discordMeta.userName ?? ''}
      defaultNickname={discordMeta.displayName ?? ''}
      {...(discordMeta.avatarUrl && { avatarUrl: discordMeta.avatarUrl })}
      onComplete={handleComplete}
    />
  );
};
