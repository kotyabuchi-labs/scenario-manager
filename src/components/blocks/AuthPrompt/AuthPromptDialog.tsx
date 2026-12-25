'use client';

import { useId, useRef } from 'react';
import { SignIn } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { PolicyNote } from '@/components/blocks/PolicyNote';
import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

import type { AuthPromptRequest } from './authPromptContext';

type AuthPromptDialogProps = {
  open: boolean;
  request: AuthPromptRequest | null;
  onClose: () => void;
  onContinue: () => void;
};

export const AuthPromptDialog = ({
  open,
  request,
  onClose,
  onContinue,
}: AuthPromptDialogProps) => {
  const continueRef = useRef<HTMLButtonElement>(null);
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
      initialFocus={() => continueRef.current}
      finalFocus={() => request?.finalFocusRef?.current ?? null}
      footer={
        <>
          <ModalDismissButton onClick={onClose}>あとで</ModalDismissButton>
          <Button
            ref={continueRef}
            type="button"
            aria-describedby={policyNoteId}
            status="primary"
            onClick={onContinue}
            prefix={<SignIn size={16} aria-hidden />}
          >
            Discordで続ける
          </Button>
        </>
      }
    >
      <p className={styles.note}>
        Discordアカウントで続けられます。初めての方は認証後にプロフィールを登録できます。
      </p>
      <PolicyNote id={policyNoteId} />
    </Modal>
  );
};

export type { AuthPromptDialogProps };
