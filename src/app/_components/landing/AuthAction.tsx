'use client';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { useAuth } from '@/context';

type AuthActionProps = {
  isAuthenticated: boolean;
  /** 未ログインの人に出す文言 */
  label: string;
  size: 'md' | 'lg';
  status?: 'primary' | 'secondary';
};

/** 未ログインならログインの案内を開き、ログイン中ならホームへ移る。 */
export const AuthAction = ({
  isAuthenticated,
  label,
  size,
  status = 'primary',
}: AuthActionProps) => {
  const openAuthPrompt = useAuthPrompt();
  // 開いたままの間に、ほかのタブでログインしていることがある。登録の途中なら、続きはホームで開く
  const viewer = useAuth();

  if (isAuthenticated || viewer.isAuthenticated || viewer.isNewUser) {
    return (
      <LinkButton href="/home" size={size} status={status}>
        ホームへ
      </LinkButton>
    );
  }

  return (
    <Button
      type="button"
      size={size}
      status={status}
      onClick={() => openAuthPrompt({})}
    >
      {label}
    </Button>
  );
};
