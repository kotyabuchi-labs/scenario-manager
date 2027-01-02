'use client';

import { useId, useRef, useSyncExternalStore } from 'react';

import { LastUsedMark } from './LastUsedMark';
import * as styles from './styles';

import { PolicyNote } from '@/components/blocks/PolicyNote';
import { Button } from '@/components/elements/button/button';
import { LoginProviderIcon } from '@/components/elements/LoginProviderIcon';
import { Modal } from '@/components/elements/modal';
import {
  getLastLoginProvider,
  subscribeLastLoginProvider,
} from '@/lib/lastLoginProvider';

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
  const lastUsedId = useId();
  const lastUsed = useSyncExternalStore(
    subscribeLastLoginProvider,
    getLastLoginProvider,
    () => null,
  );
  const describedBy = (provider: LoginProvider) =>
    provider === lastUsed ? `${policyNoteId} ${lastUsedId}` : policyNoteId;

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
          aria-describedby={describedBy('discord')}
          className={styles.loginChoices_button}
          onClick={() => onSelect('discord')}
        >
          <LoginProviderIcon provider="discord" />
          Discordで続ける
          {lastUsed === 'discord' ? <LastUsedMark id={lastUsedId} /> : null}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="subtle"
          status="secondary"
          aria-describedby={describedBy('google')}
          className={styles.loginChoices_button}
          onClick={() => onSelect('google')}
        >
          <LoginProviderIcon provider="google" />
          Googleで続ける
          {lastUsed === 'google' ? <LastUsedMark id={lastUsedId} /> : null}
        </Button>
      </div>
    </Modal>
  );
};

export type { AuthPromptDialogProps };
