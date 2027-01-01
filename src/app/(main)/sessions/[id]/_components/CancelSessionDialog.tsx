'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { cancelSessionAction } from '../actions';
import { type CancelSessionValues, cancelSessionSchema } from '../schema';
import { parseCancelSessionDraft } from '../sessionFormDrafts';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

type CancelSessionDialogProps = {
  sessionId: string;
  sessionName: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

export const CancelSessionDialog = ({
  sessionId,
  sessionName,
  open,
  onOpenChange,
}: CancelSessionDialogProps) => {
  const reasonId = useId();
  const reasonErrorId = `${reasonId}-error`;
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CancelSessionValues>({
    resolver: zodResolver(cancelSessionSchema),
    defaultValues: {
      reason: '',
    },
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-cancel:${sessionId}`,
    parse: parseCancelSessionDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  const handleExitComplete = () => {
    reset();
    setServerError(null);
  };

  const onSubmit = (data: CancelSessionValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(data),
        (isResend) => cancelSessionAction(sessionId, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('セッションを取り消せた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin('セッションを取り消せませんでした', data);
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      onOpenChange({ open: false });
    });
  };

  return (
    <ConfirmDialog
      tone="critical"
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={handleExitComplete}
      title="セッションを取り消しますか？"
      description={
        <>
          対象セッション: <strong>{sessionName}</strong>
        </>
      }
      warning="セッションは開催中止となり、状態が「中止」に変わります。入力した理由はセッションに記録されます。"
      confirmText="取り消す"
      confirmLabel="セッションを取り消す"
      cancelLabel="戻る"
      onConfirm={handleSubmit(onSubmit)}
      pending={isPending}
      error={serverError}
      mobileSheet
    >
      <div className={styles.dialog_field}>
        <label htmlFor={reasonId} className={styles.dialog_label}>
          取り消し理由
        </label>
        <Textarea
          id={reasonId}
          {...register('reason')}
          placeholder="例: 急用のため、開催を取り消します"
          rows={3}
          readOnly={isPending}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={errors.reason ? reasonErrorId : undefined}
        />
        {errors.reason ? (
          <div id={reasonErrorId}>
            <FieldError error={errors.reason} />
          </div>
        ) : null}
      </div>
    </ConfirmDialog>
  );
};
