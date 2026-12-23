'use client';

import { useState, useTransition } from 'react';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';

import type { ActionFailure } from '@/lib/actionFailure';
import type { Result } from '@/types/result';
import type { CancelApplicationValues } from '../schema';

export type CancelApplicationDialogProps = {
  sessionId: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onCancel: (
    sessionId: string,
    values: CancelApplicationValues,
  ) => Promise<Result<void, ActionFailure>>;
};

export const CancelApplicationDialog = ({
  sessionId,
  open,
  onOpenChange,
  onCancel,
}: CancelApplicationDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    if (isPending) return;

    setError(null);
    startTransition(async () => {
      const result = await onCancel(sessionId, {});
      if (!result.success) {
        setError(result.error.message);
        return;
      }

      markSessionListsDirty();
      onOpenChange({ open: false });
    });
  };

  return (
    <ConfirmDialog
      tone="negative"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      title="参加申請を取り消しますか？"
      description="このセッションへの参加申請を取り消します。セッションが募集中なら、あとでもう一度申請できます。"
      cancelLabel="戻る"
      confirmLabel="申請を取り消す"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
    />
  );
};
