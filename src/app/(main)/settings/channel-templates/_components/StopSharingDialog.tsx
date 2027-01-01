'use client';

import { useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { setTemplateSharedAction } from '../actions';
import { TEMPLATE_UNSHARE_FAILED_MESSAGE } from '../messages';
import { describeFailure } from './describeFailure';
import * as styles from './styles';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Badge } from '@/components/elements/badge';
import { formatShareId } from '@/lib/channelTemplates/shareId';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

type StopSharingDialogProps = {
  templateId: string;
  shareId: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** ログインが切れていて、案内を出すために閉じるとき */
  onLoginExpired: () => void;
  onStopped: () => void;
};

/** 渡したリンクと ID を無効にしてよいかを確かめ、共有を止める。 */
export const StopSharingDialog = ({
  templateId,
  shareId,
  open,
  onOpenChange,
  onLoginExpired,
  onStopped,
}: StopSharingDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const handleConfirm = () => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      const result = await confirmRepeatableSave(() =>
        setTemplateSharedAction(templateId, false),
      );
      if (isNil(result)) {
        setError(unconfirmedMessage('共有を止められた'));
      } else if (result.success) {
        onStopped();
      } else if (isLoginExpired(result.error)) {
        onLoginExpired();
        showLoginExpired(TEMPLATE_UNSHARE_FAILED_MESSAGE);
      } else {
        setError(
          describeFailure(TEMPLATE_UNSHARE_FAILED_MESSAGE, result.error),
        );
      }
    });
  };

  return (
    <ConfirmDialog
      tone="negative"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      title="渡したリンクと ID を無効にしますか？"
      confirmLabel="無効にする"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
    >
      <div className={styles.stopSharing_id}>
        <s className={styles.stopSharing_value}>{formatShareId(shareId)}</s>
        <Badge size="sm" variant="error">
          無効になる
        </Badge>
      </div>
    </ConfirmDialog>
  );
};

export type { StopSharingDialogProps };
