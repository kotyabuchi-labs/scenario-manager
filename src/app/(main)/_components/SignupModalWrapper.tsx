'use client';

import { useRouter } from 'next/navigation';

import { SignupModal } from '@/components/blocks/SignupModal';
import { useAuth } from '@/context';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

export const SignupModalWrapper = () => {
  const { isNewUser, discordMeta, setUser } = useAuth();
  const { addMessage } = useSystemMessageActions();
  const router = useRouter();

  const handleComplete = () => {
    if (discordMeta) {
      setUser({
        userId: '',
        discordId: discordMeta.discordId,
        nickname: discordMeta.displayName ?? '',
        avatar: discordMeta.avatarUrl,
        role: 'MEMBER',
      });
    }
    addMessage('success', '登録が完了しました！');
    // 戻ったページと共通レイアウトは登録前の内容で描かれているので、登録後の内容を取り直す
    router.refresh();
  };

  if (!isNewUser || !discordMeta) return null;

  return (
    <SignupModal
      isOpen={true}
      defaultUserName={discordMeta.userName ?? ''}
      defaultNickname={discordMeta.displayName ?? ''}
      onComplete={handleComplete}
      {...(discordMeta.avatarUrl && { avatarUrl: discordMeta.avatarUrl })}
    />
  );
};
