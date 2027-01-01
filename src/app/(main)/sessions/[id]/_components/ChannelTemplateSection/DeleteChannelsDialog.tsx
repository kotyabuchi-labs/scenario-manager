'use client';

import { useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { requestChannelDeletionAction } from '../../actions';
import {
  CHANNEL_DELETION_UNCONFIRMED_MESSAGE,
  CHANNELS_NOT_DELETED_MESSAGE,
} from '../../messages';
import * as styles from './styles';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { channelDeletionTarget } from '@/lib/channelDeletionTarget';
import {
  isLoginExpired,
  saveFailureMessage,
  settleSave,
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
      // 返事が途切れると頼めたか分からない。重ねて頼んでも結果は変わらないので、1回だけ頼み直して確かめる
      const result =
        (await settleSave(requestChannelDeletionAction(sessionId))) ??
        (await settleSave(requestChannelDeletionAction(sessionId)));
      if (isNil(result)) {
        setError(CHANNEL_DELETION_UNCONFIRMED_MESSAGE);
      } else if (result.success) {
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
    });
  };

  return (
    <ConfirmDialog
      tone="critical"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      finalFocus={finalFocus}
      title={`${channelDeletionTarget(channelCount)}を削除しますか？`}
      description={
        <span className={styles.deleteDialog_sessionName}>{sessionName}</span>
      }
      warning={
        channelCount > 0
          ? '参加者の書き込みや画像もすべて消えます。'
          : undefined
      }
      confirmText="削除する"
      confirmLabel="削除する"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
      mobileSheet
    />
  );
};
