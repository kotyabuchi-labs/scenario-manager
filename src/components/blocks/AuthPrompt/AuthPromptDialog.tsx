'use client';

import { useId, useRef } from 'react';

import * as styles from './styles';

import { PolicyNote } from '@/components/blocks/PolicyNote';
import { Button } from '@/components/elements/button/button';
import { LoginProviderIcon } from '@/components/elements/LoginProviderIcon';
import { Modal } from '@/components/elements/modal';

import type { LoginProvider } from '@/lib/loginProvider';
import type { AuthPromptRequest } from './authPromptContext';

type AuthPromptDialogProps = {
  open: boolean;
  request: AuthPromptRequest | null;
  onClose: () => void;
  onSelect: (provider: LoginProvider) => void;
};

/** ログインの方法を選んで、認証を始める。 */
export const AuthPromptDialog = ({
  open,
  request,
  onClose,
  onSelect,
}: AuthPromptDialogProps) => {
  const firstChoiceRef = useRef<HTMLButtonElement>(null);
  const policyNoteId = useId();

  return (
    <Modal
      open={open}
      onOpenChange={({ open: isOpen }) => {
        if (!isOpen) onClose();
      }}
      title="ログイン / 新規登録"
      size="sm"
      mobileSheet
      closeOnInteractOutside
      description={request?.message}
      initialFocus={() => firstChoiceRef.current}
      finalFocus={() => request?.finalFocusRef?.current ?? null}
    >
      <PolicyNote id={policyNoteId} />
      <div className={styles.loginChoices}>
        <Button
          ref={firstChoiceRef}
          type="button"
          size="lg"
          variant="subtle"
          status="secondary"
          aria-describedby={policyNoteId}
          className={styles.loginChoices_button}
          onClick={() => onSelect('discord')}
        >
          <LoginProviderIcon provider="discord" />
          Discordで続ける
        </Button>
        <Button
          type="button"
          size="lg"
          variant="subtle"
          status="secondary"
          aria-describedby={policyNoteId}
          className={styles.loginChoices_button}
          onClick={() => onSelect('google')}
        >
          <LoginProviderIcon provider="google" />
          Googleで続ける
        </Button>
      </div>
    </Modal>
  );
};

export type { AuthPromptDialogProps };
