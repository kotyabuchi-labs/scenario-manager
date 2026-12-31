'use client';

import { useState, useTransition } from 'react';

import { requestChannelDeletionAction } from '../../actions';
import { CHANNELS_NOT_DELETED_MESSAGE } from '../../messages';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { channelDeletionTarget } from '@/lib/channelDeletionTarget';
import {
  isLoginExpired,
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

type DeleteChannelsDialogProps = {
  sessionId: string;
  sessionName: string;
  /** 0 なら、カテゴリだけが残っている */
  channelCount: number;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** 送信の結果を待つ間から「削除中」にする。送信の transition の中で呼ぶ */
  onSubmit: () => void;
  onRequested: () => void;
  finalFocus: () => HTMLElement | null;
};

/** Discord のチャンネルを消す前の確認 */
export const DeleteChannelsDialog = ({
  sessionId,
  sessionName,
  channelCount,
  open,
  onOpenChange,
  onSubmit,
  onRequested,
  finalFocus,
}: DeleteChannelsDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      onSubmit();
      try {
        const result = await requestChannelDeletionAction(sessionId);
        if (result.success) {
          onRequested();
          onOpenChange({ open: false });
        } else if (isLoginExpired(result.error)) {
          onOpenChange({ open: false });
          showLoginExpired(CHANNELS_NOT_DELETED_MESSAGE);
        } else {
          setError(
            'reason' in result.error
              ? saveFailureMessage(CHANNELS_NOT_DELETED_MESSAGE, result.error)
              : result.error.message,
          );
        }
      } catch {
        setError(UNKNOWN_SAVE_OUTCOME);
      }
    });
  };

  return (
    <ConfirmDialog
      tone="critical"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      finalFocus={finalFocus}
      title="チャンネルを削除しますか？"
      description={`「${sessionName}」のために作った${channelDeletionTarget(channelCount)}を、Discord から削除します。`}
      warning="参加者の書き込みや画像もすべて消えます。"
      confirmText="削除する"
      confirmLabel="削除する"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
      mobileSheet
    />
  );
};
