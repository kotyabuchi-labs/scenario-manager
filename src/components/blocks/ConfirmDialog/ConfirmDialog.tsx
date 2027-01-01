'use client';

import { useId, useMemo, useRef } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { WarningCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { createConfirmDialogSchema } from './schema';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

import type { FormEventHandler, ReactNode } from 'react';
import type { ConfirmDialogFormValues } from './schema';

type ConfirmDialogBaseProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  title: string;
  /** 見出しだけでは分からない結果。無ければ書かない */
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: '戻る' | 'キャンセル' | '閉じる';
  confirmIcon?: ReactNode;
  /** 実行できたか分からないとき。もう一度実行させず、確定のボタンを、結果を確かめる操作にする（入力済みの言葉はそのまま残す） */
  unconfirmed?: boolean;
  onConfirm: () => void;
  pending?: boolean;
  error?: string | null;
  children?: ReactNode;
  mobileSheet?: boolean;
  onExitComplete?: () => void;
  /** children に先に書いてもらう欄があるとき、開いた直後にそこへ移す */
  initialFocus?: () => HTMLElement | null;
  /** 閉じたあとにフォーカスを移す要素。渡さなければ、開く前にフォーカスがあった要素に戻す */
  finalFocus?: () => HTMLElement | null;
};

type ConfirmDialogProps = ConfirmDialogBaseProps &
  (
    | { tone: 'positive' | 'negative' }
    | {
        tone: 'critical';
        /** 取り消せないことに加えて伝えること。無ければ書かない */
        warning?: ReactNode;
        confirmText: string;
      }
  );

/** 操作の確認。critical では指定の言葉が入力されるまで実行できない。 */
export const ConfirmDialog = (props: ConfirmDialogProps) => {
  const {
    open,
    onOpenChange,
    title,
    description,
    confirmLabel,
    cancelLabel = 'キャンセル',
    confirmIcon,
    unconfirmed: isUnconfirmed = false,
    onConfirm,
    pending: isPending = false,
    error = null,
    children,
    mobileSheet = false,
    onExitComplete,
    initialFocus,
    finalFocus,
    tone,
  } = props;

  const formId = useId();
  const inputId = `${formId}-typed`;
  const labelId = `${formId}-label`;
  const warningId = `${formId}-warning`;
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const isCritical = tone === 'critical';
  const confirmText = isCritical ? props.confirmText : undefined;
  const schema = useMemo(
    () => createConfirmDialogSchema(confirmText),
    [confirmText],
  );
  const { control, handleSubmit, reset } = useForm<ConfirmDialogFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { typed: '' },
  });
  const { field } = useController({ control, name: 'typed' });
  const isConfirmDisabled =
    isCritical && !schema.safeParse({ typed: field.value }).success;

  const handleExitComplete = () => {
    reset();
    onExitComplete?.();
  };

  const handleCriticalSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (isPending || isConfirmDisabled) return;
    void handleSubmit(() => onConfirm())();
  };

  return (
    <Modal
      role="alertdialog"
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      dismissible={!isPending}
      onExitComplete={handleExitComplete}
      {...(isNil(finalFocus) ? {} : { finalFocus })}
      title={title}
      description={description}
      alert={error}
      mobileSheet={mobileSheet}
      showCloseButton={false}
      closeOnInteractOutside={false}
      initialFocus={() => {
        if (!isNil(initialFocus)) return initialFocus();
        if (isCritical) return inputRef.current;
        return isPending ? null : cancelRef.current;
      }}
      footer={
        <>
          <ModalDismissButton
            ref={cancelRef}
            disabled={isPending}
            onClick={() => onOpenChange({ open: false })}
          >
            {cancelLabel}
          </ModalDismissButton>
          <Button
            type={isCritical ? 'submit' : 'button'}
            form={isCritical ? formId : undefined}
            status={tone === 'positive' || isUnconfirmed ? 'primary' : 'danger'}
            size="md"
            prefix={confirmIcon}
            loading={isPending}
            aria-disabled={isConfirmDisabled || undefined}
            aria-describedby={isConfirmDisabled ? labelId : undefined}
            onClick={isCritical ? undefined : () => onConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {isCritical ? (
        <div
          id={warningId}
          className={styles.confirmDialog_warning}
          role="note"
        >
          <WarningCircle
            size={16}
            className={styles.confirmDialog_warningIcon}
            aria-hidden
          />
          <div className={styles.confirmDialog_warningBody}>
            <strong>この操作は取り消せません。</strong>
            {isNil(props.warning) ? null : <div>{props.warning}</div>}
          </div>
        </div>
      ) : null}
      {children}
      {isCritical ? (
        <form
          id={formId}
          className={styles.confirmDialog_field}
          onSubmit={handleCriticalSubmit}
        >
          <label
            id={labelId}
            htmlFor={inputId}
            className={styles.confirmDialog_label}
          >
            確認のため「{confirmText}」と入力してください
          </label>
          <Input
            {...field}
            ref={(node) => {
              inputRef.current = node;
              field.ref(node);
            }}
            id={inputId}
            aria-describedby={warningId}
            type="text"
            autoComplete="off"
            placeholder={confirmText}
            readOnly={isPending || isUnconfirmed}
          />
        </form>
      ) : null}
    </Modal>
  );
};

export type { ConfirmDialogProps };
