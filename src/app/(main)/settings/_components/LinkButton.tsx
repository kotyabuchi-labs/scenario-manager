'use client';

import { useEffect, useRef } from 'react';

import { Button } from '@/components/elements/button/button';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';

type LinkButtonProps = {
  provider: LoginProvider;
  /** 認証の画面を開いている途中 */
  isStarting: boolean;
  /** この押しボタンから始めた連携に失敗した */
  hasFailed: boolean;
  onClick: () => void;
};

/** ログイン方法を足す認証を始める。 */
export const LinkButton = ({
  provider,
  isStarting,
  hasFailed,
  onClick,
}: LinkButtonProps) => {
  const ref = useRef<HTMLButtonElement>(null);

  // スマホでは画面を開き直して戻るので、失敗した所まで送ってやり直せるようにする
  useEffect(() => {
    if (hasFailed) ref.current?.focus();
  }, [hasFailed]);

  return (
    <Button
      ref={ref}
      type="button"
      variant="subtle"
      status="secondary"
      size="sm"
      loading={isStarting}
      aria-label={`${LOGIN_PROVIDER_NAMES[provider]}を連携`}
      onClick={onClick}
    >
      連携
    </Button>
  );
};
