'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { removeParticipantAction } from '../../actions';
import {
  creatorLosesManagementWarning,
  KEEPER_LEAVES_WARNING,
  REMOVE_PARTICIPANT_FAILED_MESSAGE,
} from '../../messages';
import {
  ORGANIZER_MESSAGE_MAX_LENGTH,
  type RemoveParticipantValues,
  removeParticipantSchema,
} from '../../schema';
import {
  parseRemoveParticipantDraft,
  type RemoveParticipantDraft,
} from '../../sessionFormDrafts';
import * as styles from '../styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

import type { RefObject } from 'react';

type RemoveParticipantTarget = RemoveParticipantDraft['target'];

type RemoveParticipantDialogProps = {
  sessionId: string;
  /** 外す参加者。閉じる動きの間も名前を出すため、閉じたあとも残してよい */
  target: RemoveParticipantTarget | null;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** ログインし直して入力を戻すとき、外そうとしていた参加者で開き直す */
  onRestore: (target: RemoveParticipantTarget) => void;
  /** 外すとメニューのボタンごとカードが消えるため、代わりにフォーカスを移す見出し */
  headingRef: RefObject<HTMLElement | null>;
};

/** 主催者が、確定した参加者を外すダイアログ */
export const RemoveParticipantDialog = ({
  sessionId,
  target,
  open,
  onOpenChange,
  onRestore,
  headingRef,
}: RemoveParticipantDialogProps) => {
  const formId = useId();
  const messageId = `${formId}-message`;
  const countId = `${messageId}-count`;
  const errorId = `${messageId}-error`;
  const noteId = `${formId}-note`;
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const isRemoved = useRef(false);
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RemoveParticipantValues>({
    resolver: zodResolver(removeParticipantSchema),
    defaultValues: { message: '' },
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-remove-participant:${sessionId}`,
    parse: parseRemoveParticipantDraft,
    onRestore: ({ target: restored, message }) => {
      reset({ message }, { keepDefaultValues: true });
      onRestore(restored);
    },
  });

  const { ref: registerMessageRef, ...messageField } = register('message');
  const messageLength = useWatch({ control, name: 'message' }).length;
  const name = target?.name ?? '';

  const handleClose = () => {
    if (isPending) return;
    isRemoved.current = false;
    onOpenChange({ open: false });
  };

  const handleExitComplete = () => {
    reset();
    setServerError(null);
  };

  const onSubmit = (data: RemoveParticipantValues) => {
    if (isPending || target === null) return;
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify([target.userId, data]),
        (isResend) =>
          removeParticipantAction(sessionId, target.userId, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('参加者を外せた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(REMOVE_PARTICIPANT_FAILED_MESSAGE, {
          ...data,
          target,
        });
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      isRemoved.current = true;
      onOpenChange({ open: false });
      addMessage('success', `${target.name}さんを参加者から外しました`);
      router.refresh();
    });
  };

  const footer = (
    <>
      <ModalDismissButton onClick={handleClose} disabled={isPending}>
        キャンセル
      </ModalDismissButton>
      <Button
        type="submit"
        status="danger"
        size="md"
        loading={isPending}
        loadingText="外しています..."
        form={formId}
        aria-describedby={noteId}
      >
        外す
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
      title={`${name}さんを参加者から外す`}
      size="md"
      dismissible={!isPending}
      initialFocus={() => messageRef.current}
      finalFocus={() => (isRemoved.current ? headingRef.current : null)}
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
          <label htmlFor={messageId} className={styles.dialog_label}>
            {name}さんへのメッセージ
          </label>
          <Textarea
            id={messageId}
            {...messageField}
            ref={(node) => {
              messageRef.current = node;
              registerMessageRef(node);
            }}
            placeholder="例: 連絡が取れなかったため、今回は見送りとさせてください"
            rows={3}
            maxLength={ORGANIZER_MESSAGE_MAX_LENGTH}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={
              errors.message
                ? `${noteId} ${countId} ${errorId}`
                : `${noteId} ${countId}`
            }
          />
          <p id={countId} className={styles.charCount()}>
            {messageLength} / {ORGANIZER_MESSAGE_MAX_LENGTH}文字
          </p>
          {errors.message ? (
            <div id={errorId}>
              <FieldError error={errors.message} />
            </div>
          ) : null}
        </div>
        <div id={noteId} className={styles.dialog_note}>
          {target?.isLastKeeper ? (
            <strong>{KEEPER_LEAVES_WARNING}</strong>
          ) : null}
          {target?.isCreator ? (
            <strong>{creatorLosesManagementWarning(name)}</strong>
          ) : null}
          <p className={styles.dialog_noteLine}>
            <Bell size={16} aria-hidden="true" />
            本人に通知されます
          </p>
        </div>
      </form>
    </Modal>
  );
};

export type { RemoveParticipantDialogProps, RemoveParticipantTarget };
