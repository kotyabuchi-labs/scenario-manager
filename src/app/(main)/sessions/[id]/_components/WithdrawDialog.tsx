'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LockSimple } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { withdrawFromSessionAction } from '../actions';
import { KEEPER_LEAVES_WARNING } from '../messages';
import { type WithdrawValues, withdrawSchema } from '../schema';
import { parseWithdrawDraft } from '../sessionFormDrafts';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

type WithdrawDialogProps = {
  sessionId: string;
  /** 辞退する人がただ1人の GM か（GM がいなくなることを知らせる） */
  isLastKeeper?: boolean;
  /** 辞退する人がセッションの作成者か（辞退しても管理を続けられることを知らせる） */
  isCreator?: boolean;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

const MAX_REASON_LENGTH = withdrawSchema.shape.reason.maxLength ?? 200;

const KEEPER_WARNING = (
  <>
    <strong>{KEEPER_LEAVES_WARNING}</strong>
    辞退すると、GMの枠の参加申請を承認するまで、GMの決まっていないセッションになります。
  </>
);

const CREATOR_NOTE = '辞退しても、作成者としてセッションの管理を続けられます。';

/** セッションの参加者が辞退の理由を入力するダイアログ */
export const WithdrawDialog = ({
  sessionId,
  isLastKeeper = false,
  isCreator = false,
  open,
  onOpenChange,
}: WithdrawDialogProps) => {
  const formId = useId();
  const reasonId = `${formId}-reason`;
  const countId = `${reasonId}-count`;
  const errorId = `${reasonId}-error`;
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<WithdrawValues>({
    resolver: zodResolver(withdrawSchema),
    defaultValues: {
      reason: '',
    },
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-withdraw:${sessionId}`,
    parse: parseWithdrawDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  const { ref: registerReasonRef, ...reasonField } = register('reason');
  const reasonLength = useWatch({ control, name: 'reason' }).length;

  const handleClose = () => {
    if (!isPending) onOpenChange({ open: false });
  };

  const handleExitComplete = () => {
    reset();
    setServerError(null);
  };

  const onSubmit = (data: WithdrawValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(data),
        (isResend) => withdrawFromSessionAction(sessionId, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('辞退できた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin('辞退できませんでした', data);
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      reset();
      onOpenChange({ open: false });
    });
  };

  const footer = (
    <>
      <ModalDismissButton onClick={handleClose} disabled={isPending}>
        戻る
      </ModalDismissButton>
      <Button
        type="submit"
        status="danger"
        size="md"
        loading={isPending}
        loadingText="辞退中..."
        form={formId}
      >
        辞退する
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) handleClose();
      }}
      onExitComplete={handleExitComplete}
      title="セッションから辞退しますか？"
      description={
        isLastKeeper || isCreator ? (
          <>
            {isLastKeeper ? KEEPER_WARNING : null}
            {isCreator ? CREATOR_NOTE : null}
          </>
        ) : undefined
      }
      size="md"
      initialFocus={() => reasonRef.current}
      showCloseButton={!isPending}
      closeOnEscape={!isPending}
      alert={serverError}
      footer={footer}
    >
      <form
        id={formId}
        onSubmit={handleSubmit(onSubmit)}
        className={styles.dialog_form}
        noValidate
      >
        <div className={styles.dialog_field}>
          <div className={styles.dialog_labelRow}>
            <label htmlFor={reasonId} className={styles.dialog_label}>
              辞退の理由
              <span className={styles.dialog_requiredBadge} aria-hidden>
                必須
              </span>
            </label>
            {isLastKeeper ? null : (
              <Badge
                size="xs"
                variant="muted"
                icon={<LockSimple size={12} aria-hidden="true" />}
              >
                GMだけに通知
              </Badge>
            )}
          </div>
          <Textarea
            id={reasonId}
            {...reasonField}
            ref={(node) => {
              reasonRef.current = node;
              registerReasonRef(node);
            }}
            placeholder="例: 体調不良のため、参加が難しくなりました"
            rows={4}
            maxLength={MAX_REASON_LENGTH}
            required
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? `${countId} ${errorId}` : countId}
          />
          <p
            id={countId}
            className={styles.charCount({
              warning: reasonLength > MAX_REASON_LENGTH,
            })}
          >
            {reasonLength} / {MAX_REASON_LENGTH}文字
          </p>
          {errors.reason ? (
            <div id={errorId}>
              <FieldError error={errors.reason} />
            </div>
          ) : null}
        </div>
      </form>
    </Modal>
  );
};
