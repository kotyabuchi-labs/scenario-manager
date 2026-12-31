'use client';

import { useMemo, useState, useTransition } from 'react';
import { PencilSimple, Trash } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import {
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
} from '../../actions';
import {
  DELETE_FAILED_SUMMARY,
  DELETE_UNCONFIRMED_MESSAGE,
} from '../../messages';
import { DELETE_DIALOG } from './deleteDialog';
import { ModeratorDeleteDialog } from './ModeratorDeleteDialog';
import * as styles from './styles';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { FeedbackModal } from '@/components/blocks/FeedbackModal';
import { Button } from '@/components/elements/button/button';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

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
  /** 運営の削除で応答が返らず、消えたかどうかが分からない */
  const [isDeleteUnconfirmed, setIsDeleteUnconfirmed] = useState(false);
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
      try {
        const result = isNil(reason)
          ? await deleteFeedbackAction(feedbackId)
          : await deleteFeedbackAsModeratorAction(feedbackId, reason);
        if (!result.success) {
          setDeleteError(
            'reason' in result.error
              ? saveFailureMessage(DELETE_FAILED_SUMMARY, result.error)
              : result.error.message,
          );
          return;
        }
      } catch {
        setDeleteError(
          isNil(reason) ? UNKNOWN_SAVE_OUTCOME : DELETE_UNCONFIRMED_MESSAGE,
        );
        setIsDeleteUnconfirmed(!isNil(reason));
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
              setIsDeleteUnconfirmed(false);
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
              unconfirmed={isDeleteUnconfirmed}
            />
          )}
        </>
      )}
    </div>
  );
};
