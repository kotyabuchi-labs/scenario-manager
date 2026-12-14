'use client';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { LinkButton } from '@/components/elements/link-button';
import { useDiscordAuth } from '@/hooks/useDiscordAuth';

type AuthActionProps = {
  isAuthenticated: boolean;
  size: 'md' | 'lg';
  status?: 'primary' | 'secondary';
};

export const AuthAction = ({
  isAuthenticated,
  size,
  status = 'primary',
}: AuthActionProps) => {
  const { login } = useDiscordAuth();

  if (isAuthenticated) {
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
      prefix={
        <span className={styles.auth_icon} aria-hidden="true">
          <DiscordIcon />
        </span>
      }
      onClick={() => login()}
    >
      Discordでログイン
    </Button>
  );
};
