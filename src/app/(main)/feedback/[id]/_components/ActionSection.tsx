'use client';

import { useMemo, useState, useTransition } from 'react';
import { PencilSimple, Trash } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';

import { deleteFeedbackAction } from '../../actions';
import * as styles from './styles';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { FeedbackModal } from '@/components/blocks/FeedbackModal';
import { Button } from '@/components/elements/button/button';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { FeedbackFormValues } from '@/components/blocks/FeedbackModal/schema';

const DELETE_ERROR_MESSAGE =
  '投稿を削除できませんでした。時間をおいて再度お試しください';
const DELETE_CONFIRM_TEXT = '削除する';

type ActionSectionProps = {
  feedbackId: string;
  isAuthor: boolean;
  status: string;
  feedback: {
    category: string;
    title: string;
    description: string;
  };
};

export const ActionSection = ({
  feedbackId,
  isAuthor,
  status,
  feedback,
}: ActionSectionProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const { addMessage } = useSystemMessageActions();

  const editTarget = useMemo(
    () => ({
      feedbackId,
      category: feedback.category as FeedbackFormValues['category'],
      title: feedback.title,
      description: feedback.description,
    }),
    [feedbackId, feedback.category, feedback.title, feedback.description],
  );

  if (!isAuthor) return null;

  const canEdit = status === 'NEW' || status === 'TRIAGED';
  const canDelete = status === 'NEW';

  if (!canEdit && !canDelete) return null;

  const handleDelete = () => {
    if (isPending) return;
    setDeleteError(null);
    startTransition(async () => {
      try {
        const result = await deleteFeedbackAction(feedbackId);
        if (!result.success) {
          setDeleteError(DELETE_ERROR_MESSAGE);
          return;
        }
      } catch {
        setDeleteError(DELETE_ERROR_MESSAGE);
        return;
      }

      addMessage('success', 'フィードバックを削除しました');
      router.push('/feedback');
    });
  };

  return (
    <div className={styles.actionSection}>
      {canEdit && (
        <>
          <Button
            variant="outline"
            status="secondary"
            size="sm"
            onClick={() => setIsEditModalOpen(true)}
            aria-label="このフィードバックを編集"
          >
            <PencilSimple size={16} />
            編集
          </Button>
          <FeedbackModal
            open={isEditModalOpen}
            onOpenChange={(d) => setIsEditModalOpen(d.open)}
            editTarget={editTarget}
          />
        </>
      )}

      {canDelete && (
        <>
          <Button
            status="danger"
            size="sm"
            onClick={() => {
              setDeleteError(null);
              setIsDeleteModalOpen(true);
            }}
            aria-label="このフィードバックを削除"
          >
            <Trash size={16} />
            削除
          </Button>

          <ConfirmDialog
            tone="critical"
            open={isDeleteModalOpen}
            onOpenChange={(d) => setIsDeleteModalOpen(d.open)}
            title="フィードバックを削除しますか？"
            description={`「${feedback.title}」を削除します。`}
            warning="関連する投票・コメントもすべて削除されます。"
            confirmText={DELETE_CONFIRM_TEXT}
            confirmLabel={DELETE_CONFIRM_TEXT}
            onConfirm={handleDelete}
            pending={isPending}
            error={deleteError}
          />
        </>
      )}
    </div>
  );
};
