'use client';

import { useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { deleteChannelTemplateAction } from '../actions';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import {
  CHANNEL_TEMPLATE_PRESETS,
  DEFAULT_TEMPLATE_ID,
} from '@/lib/channelTemplates/presets';
import {
  isLoginExpired,
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

const DELETE_FAILED_SUMMARY = 'テンプレートを削除できませんでした';

/** 使っているセッションがあれば、「標準」に変わることを示す。件数が分からなければ、件数だけを省く */
const describeDeletion = (sessionCount: number | null) => {
  const count = isNil(sessionCount) ? '' : `${sessionCount}件の`;
  const effect =
    sessionCount === 0
      ? '削除すると元に戻せません。'
      : `このテンプレートを選んでいる${count}セッションは「${CHANNEL_TEMPLATE_PRESETS[DEFAULT_TEMPLATE_ID].name}」に変わります。`;
  return `${effect}作成済みのチャンネルは変わりません。`;
};

type DeleteTemplateDialogProps = {
  templateId: string;
  name: string;
  /** 削除すると「標準」に変わるセッションの数。取得できなければ null */
  sessionCount: number | null;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onDeleted: () => void;
};

/** テンプレートを消してよいかを確かめ、消す。 */
export const DeleteTemplateDialog = ({
  templateId,
  name,
  sessionCount,
  open,
  onOpenChange,
  onDeleted,
}: DeleteTemplateDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const handleConfirm = () => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteChannelTemplateAction(templateId);
        if (result.success) {
          onDeleted();
        } else if (isLoginExpired(result.error)) {
          onOpenChange({ open: false });
          showLoginExpired(DELETE_FAILED_SUMMARY);
        } else {
          setError(
            'reason' in result.error
              ? saveFailureMessage(DELETE_FAILED_SUMMARY, result.error)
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
      tone="negative"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      title={`「${name}」を削除しますか？`}
      description={describeDeletion(sessionCount)}
      confirmLabel="削除する"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
    />
  );
};

export type { DeleteTemplateDialogProps };
