'use client';

import { useRef } from 'react';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

type PlayedConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  /** isPlayedMarked は、投稿と一緒にプレイ済みにするか */
  onPost: (isPlayedMarked: boolean) => void;
  /** 閉じ終わったとき */
  onExitComplete?: () => void;
};

/** 未プレイのシナリオにレビューを投稿する前に、プレイ済みにするかを確かめる。 */
export const PlayedConfirmDialog = ({
  open,
  onClose,
  onPost,
  onExitComplete = () => undefined,
}: PlayedConfirmDialogProps) => {
  const postRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal
      role="alertdialog"
      size="sm"
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      onExitComplete={onExitComplete}
      title="プレイ済みにしますか？"
      description="このシナリオは、まだプレイ済みになっていません。"
      showCloseButton={false}
      initialFocus={() => postRef.current}
    >
      <div className={styles.playedConfirm_actions}>
        <Button
          ref={postRef}
          type="button"
          status="primary"
          size="md"
          onClick={() => onPost(true)}
        >
          プレイ済みにして投稿
        </Button>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="md"
          onClick={() => onPost(false)}
        >
          プレイ済みにせず投稿
        </Button>
        <ModalDismissButton onClick={onClose}>キャンセル</ModalDismissButton>
      </div>
    </Modal>
  );
};

export type { PlayedConfirmDialogProps };
