'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { updateSessionPhaseAction } from '../actions';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { SessionPhases } from '@/db/enum';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

type ReopenRecruitingDialogProps = {
  sessionId: string;
  expectedUpdatedAt: string;
  /** 満席のときに出す札。埋まったまま再開しても、新しく承認できない */
  fullSeatLabel: string | null;
  onEditCapacity: () => void;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

const UNKNOWN_OUTCOME =
  '結果を確認できませんでした。ページを再読み込みして、募集中になったか確かめてください';

/** 準備中のセッションを募集中に戻す確認 */
export const ReopenRecruitingDialog = ({
  sessionId,
  expectedUpdatedAt,
  fullSeatLabel,
  onEditCapacity,
  open,
  onOpenChange,
}: ReopenRecruitingDialogProps) => {
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  // 閉じ終わってから編集を開く（閉じるときのフォーカスの戻りに負けないように）
  const [opensCapacity, setOpensCapacity] = useState(false);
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
      onExitComplete={() => {
        setError(null);
        if (!opensCapacity) return;
        setOpensCapacity(false);
        onEditCapacity();
      }}
      title="募集を再開しますか？"
      confirmLabel="再開する"
      onConfirm={handleConfirm}
      pending={isPending}
      error={error}
    >
      {isNil(fullSeatLabel) ? null : (
        <div className={styles.dialog_seatFull}>
          <Badge variant="muted">{fullSeatLabel}</Badge>
          <Button
            type="button"
            variant="subtle"
            status="secondary"
            size="sm"
            onClick={() => {
              setOpensCapacity(true);
              onOpenChange({ open: false });
            }}
          >
            参加上限を変更
          </Button>
        </div>
      )}
    </ConfirmDialog>
  );
};

export type { ReopenRecruitingDialogProps };
