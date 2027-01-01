'use client';

import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';

import { DELETION_REASON_MAX_LENGTH, deletionReasonSchema } from '../schema';
import { DELETE_DIALOG } from './deleteDialog';
import { ModeratorDeletionWarning } from './ModeratorDeletionWarning';
import * as styles from './styles';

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
  /** 応答が返らず、消えたかどうかが分からない。もう一度は実行させず、一覧で確かめてもらう */
  unconfirmed: boolean;
};

/** 運営が投稿を削除する確認。削除の記録に残す理由を書いてもらう。 */
export const ModeratorDeleteDialog = ({
  open,
  onOpenChange,
  feedbackTitle,
  onConfirm,
  pending,
  error,
  unconfirmed,
}: ModeratorDeleteDialogProps) => {
  const reasonId = useId();
  const errorId = `${reasonId}-error`;
  const countId = `${reasonId}-count`;
  const router = useRouter();
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DeletionReasonFormValues>({
    resolver: zodResolver(deletionReasonSchema),
    defaultValues: { reason: '' },
  });
  const reason = useWatch({ control, name: 'reason' });

  return (
    <ConfirmDialog
      tone="critical"
      title={DELETE_DIALOG.title}
      warning={<ModeratorDeletionWarning />}
      confirmText={DELETE_DIALOG.confirmText}
      confirmLabel={unconfirmed ? '一覧を確かめる' : DELETE_DIALOG.confirmText}
      open={open}
      onOpenChange={onOpenChange}
      description={DELETE_DIALOG.description(feedbackTitle)}
      cancelLabel={unconfirmed ? '閉じる' : 'キャンセル'}
      unconfirmed={unconfirmed}
      onConfirm={handleSubmit((values) =>
        unconfirmed ? router.push('/feedback') : onConfirm(values.reason),
      )}
      pending={pending}
      error={error}
      onExitComplete={reset}
      initialFocus={() => document.getElementById(reasonId)}
    >
      <FormField
        id={reasonId}
        label="削除の理由"
        required
        error={errors.reason}
        errorId={errorId}
      >
        <Textarea
          id={reasonId}
          {...register('reason')}
          aria-required="true"
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={errors.reason ? `${countId} ${errorId}` : countId}
          placeholder="例: 個人の連絡先が書かれていたため"
          rows={3}
          maxLength={DELETION_REASON_MAX_LENGTH}
          readOnly={pending || unconfirmed}
        />
        <span id={countId} className={styles.deletionReasonCount}>
          {reason.length} / {DELETION_REASON_MAX_LENGTH}
        </span>
      </FormField>
    </ConfirmDialog>
  );
};
