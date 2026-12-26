'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { updateSessionPhaseAction } from '../actions';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { SessionPhases } from '@/db/enum';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

type ReopenRecruitingDialogProps = {
  sessionId: string;
  expectedUpdatedAt: string;
  /** プレイヤーの席が埋まっているか。埋まったまま再開しても、新しく承認できない */
  isFull: boolean;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

const UNKNOWN_OUTCOME =
  '結果を確認できませんでした。ページを再読み込みして、募集中になったか確かめてください';

/** 準備中のセッションを募集中に戻す確認 */
export const ReopenRecruitingDialog = ({
  sessionId,
  expectedUpdatedAt,
  isFull,
  open,
  onOpenChange,
}: ReopenRecruitingDialogProps) => {
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    if (isPending) return;
    setError(null);

    startTransition(async () => {
      try {
        const result = await updateSessionPhaseAction(
          sessionId,
          SessionPhases.RECRUITING.value,
          expectedUpdatedAt,
        );
        if (!result.success) {
          setError(result.error.message);
          return;
        }

        markSessionListsDirty();
        onOpenChange({ open: false });
        addMessage('success', '募集を再開しました');
        router.refresh();
      } catch {
        setError(UNKNOWN_OUTCOME);
      }
    });
  };

  return (
    <ConfirmDialog
      tone="positive"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      title="募集を再開しますか？"
      description={
        isFull
          ? 'プレイヤーの席は埋まっています。新しく迎えるには、参加上限数を増やしてください。'
          : '再開すると、新しい参加申請を受け付けます。'
      }
      confirmLabel="再開する"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
    />
  );
};

export type { ReopenRecruitingDialogProps };
