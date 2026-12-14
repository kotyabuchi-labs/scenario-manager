'use client';

import { useEffect, useId, useRef } from 'react';

import { useAuthPrompt } from './authPromptContext';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';

type LoginRequiredProps = {
  message: string;
  title?: string;
};

/** 認証が必要な画面にログインの案内と操作を表示する。 */
export const LoginRequired = ({
  message,
  title = 'ログインが必要です',
}: LoginRequiredProps) => {
  const headingId = useId();
  const openAuthPrompt = useAuthPrompt();
  const hasOpened = useRef(false);

  useEffect(() => {
    if (hasOpened.current) return;
    hasOpened.current = true;
    openAuthPrompt({ message });
  }, [message, openAuthPrompt]);

  return (
    <section aria-labelledby={headingId} className={styles.loginRequired_panel}>
      <h1 id={headingId} className={styles.loginRequired_title}>
        {title}
      </h1>
      <p className={styles.loginRequired_message}>{message}</p>
      <div className={styles.loginRequired_actions}>
        <Button
          type="button"
          variant="solid"
          status="primary"
          onClick={() => openAuthPrompt({ message })}
        >
          ログイン / 新規登録
        </Button>
        <LinkButton href="/" variant="subtle" status="secondary">
          トップへ戻る
        </LinkButton>
      </div>
    </section>
  );
};

export type { LoginRequiredProps };
