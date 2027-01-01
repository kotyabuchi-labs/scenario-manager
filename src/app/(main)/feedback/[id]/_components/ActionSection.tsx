'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { PencilSimple, Trash } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import {
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
} from '../../actions';
import {
  DELETE_FAILED_MESSAGE,
  DELETE_UNCONFIRMED_MESSAGE,
} from '../../messages';
import { DELETE_DIALOG } from './deleteDialog';
import { ModeratorDeleteDialog } from './ModeratorDeleteDialog';
import * as styles from './styles';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { FeedbackModal } from '@/components/blocks/FeedbackModal';
import { Button } from '@/components/elements/button/button';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { saveFailureMessage } from '@/lib/saveFailureMessage';

import type { FeedbackFormValues } from '@/components/blocks/FeedbackModal/schema';

type ActionSectionProps = {
  feedbackId: string;
  isAuthor: boolean;
  isModerator: boolean;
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
  isModerator,
  status,
  feedback,
}: ActionSectionProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const unconfirmedDelete = useRef<string | null>(null);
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

  const canEdit = isAuthor && (status === 'NEW' || status === 'TRIAGED');
  const canDeleteOwn = isAuthor && status === 'NEW';
  const canDelete = canDeleteOwn || isModerator;

  if (!canEdit && !canDelete) return null;

  /** 理由は、運営として削除するときだけ渡す。 */
  const handleDelete = (reason?: string) => {
    if (isPending) return;
    setDeleteError(null);
    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedDelete,
        feedbackId,
        (isResend) =>
          isNil(reason)
            ? deleteFeedbackAction(feedbackId, isResend)
            : deleteFeedbackAsModeratorAction(feedbackId, reason, isResend),
      );
      if (isNil(result)) {
        setDeleteError(DELETE_UNCONFIRMED_MESSAGE);
        return;
      }
      if (!result.success) {
        setDeleteError(
          'reason' in result.error
            ? saveFailureMessage(DELETE_FAILED_MESSAGE, result.error)
            : result.error.message,
        );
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

          {canDeleteOwn ? (
            <ConfirmDialog
              tone="critical"
              title={DELETE_DIALOG.title}
              warning={DELETE_DIALOG.warning}
              confirmText={DELETE_DIALOG.confirmText}
              confirmLabel={DELETE_DIALOG.confirmText}
              open={isDeleteModalOpen}
              onOpenChange={(d) => setIsDeleteModalOpen(d.open)}
              description={DELETE_DIALOG.description(feedback.title)}
              onConfirm={() => handleDelete()}
              pending={isPending}
              error={deleteError}
            />
          ) : (
            <ModeratorDeleteDialog
              open={isDeleteModalOpen}
              onOpenChange={(d) => setIsDeleteModalOpen(d.open)}
              feedbackTitle={feedback.title}
              onConfirm={handleDelete}
              pending={isPending}
              error={deleteError}
            />
          )}
        </>
      )}
    </div>
  );
};
