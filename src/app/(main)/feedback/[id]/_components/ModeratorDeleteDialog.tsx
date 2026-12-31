'use client';

import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { ModeratorOnlyBadge } from '../../_components/ModeratorOnlyBadge';
import { DELETION_REASON_MAX_LENGTH, deletionReasonSchema } from '../schema';
import { DELETE_DIALOG } from './deleteDialog';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { FormField } from '@/components/elements/form-field/form-field';
import { Textarea } from '@/components/elements/textarea/textarea';

import type { ConfirmDialogProps } from '@/components/blocks/ConfirmDialog';
import type { DeletionReasonFormValues } from '../schema';

type ModeratorDeleteDialogProps = Required<
  Pick<ConfirmDialogProps, 'open' | 'onOpenChange' | 'pending' | 'error'>
> & {
  feedbackTitle: string;
  onConfirm: (reason: string) => void;
};

/** 運営が投稿を削除する確認。削除の記録に残す理由を書いてもらう。 */
export const ModeratorDeleteDialog = ({
  open,
  onOpenChange,
  feedbackTitle,
  onConfirm,
  pending,
  error,
}: ModeratorDeleteDialogProps) => {
  const reasonId = useId();
  const errorId = `${reasonId}-error`;
  const audienceId = `${reasonId}-audience`;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DeletionReasonFormValues>({
    resolver: zodResolver(deletionReasonSchema),
    defaultValues: { reason: '' },
  });

  return (
    <ConfirmDialog
      tone="critical"
      title={DELETE_DIALOG.title}
      warning={DELETE_DIALOG.warning}
      confirmText={DELETE_DIALOG.confirmText}
      confirmLabel={DELETE_DIALOG.confirmText}
      open={open}
      onOpenChange={onOpenChange}
      description={DELETE_DIALOG.description(feedbackTitle)}
      onConfirm={handleSubmit(({ reason }) => onConfirm(reason))}
      pending={pending}
      error={error}
      onExitComplete={reset}
      initialFocus={() => document.getElementById(reasonId)}
    >
      <FormField
        id={reasonId}
        label="削除の理由"
        labelAside={
          <span id={audienceId}>
            <ModeratorOnlyBadge />
          </span>
        }
        required
        error={errors.reason}
        errorId={errorId}
      >
        <Textarea
          id={reasonId}
          {...register('reason')}
          aria-required="true"
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={
            errors.reason ? `${audienceId} ${errorId}` : audienceId
          }
          placeholder="例: 個人の連絡先が書かれていたため"
          rows={3}
          maxLength={DELETION_REASON_MAX_LENGTH}
          readOnly={pending}
        />
      </FormField>
    </ConfirmDialog>
  );
};
