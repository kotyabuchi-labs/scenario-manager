'use client';

import { type FormEventHandler, useEffect, useId, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Warning } from '@phosphor-icons/react/ssr';

import { WITHDRAWAL_CONFIRM_TEXT } from './constants';
import * as styles from './styles';
import { useWithdrawal } from './useWithdrawal';
import { WithdrawalCancelled } from './WithdrawalCancelled';
import { WithdrawalEffects } from './WithdrawalEffects';
import { WithdrawalLeaving } from './WithdrawalLeaving';

import {
  type ConfirmDialogFormValues,
  createConfirmDialogSchema,
} from '@/components/blocks/ConfirmDialog';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RetryButton } from '@/components/elements/retry-button';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const confirmSchema = createConfirmDialogSchema(WITHDRAWAL_CONFIRM_TEXT);

/** 「退会する」と、押すと開く退会の確認。 */
export const WithdrawalDialog = () => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isValid: isConfirmed },
  } = useForm<ConfirmDialogFormValues>({
    mode: 'onChange',
    resolver: zodResolver(confirmSchema),
    defaultValues: { typed: '' },
  });
  const {
    isOpen,
    setOpen,
    sessions,
    load,
    isLoading,
    submit,
    isPending,
    error,
  } = useWithdrawal();
  const formId = useId();
  const inputId = `${formId}-typed`;
  const labelId = `${formId}-label`;
  const cancelledId = `${formId}-cancelled`;
  const warningId = `${formId}-warning`;
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isReady = sessions !== null && sessions !== 'failed';

  // 開き直したときも、送ったあとに一覧が変わったときも、確認をやり直してもらう
  // biome-ignore lint/correctness/useExhaustiveDependencies: 一覧を読み込むたびに空に戻す
  useEffect(() => {
    reset();
  }, [sessions, reset]);

  // 読み込んでいるあいだは「閉じる」にフォーカスがあり、読み込めると無くなる
  useEffect(() => {
    if (isReady) document.getElementById(inputId)?.focus();
  }, [isReady, inputId]);

  // 送ったあとの読み直しに失敗すると、フォーカスのあった入力欄やボタンが無くなる
  useEffect(() => {
    if (sessions === 'failed') closeButtonRef.current?.focus();
  }, [sessions]);

  const handleFormSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    void handleSubmit(() => submit())();
  };

  const modalProps = {
    open: isOpen,
    onOpenChange: (details: { open: boolean }) => setOpen(details.open),
    size: 'sm',
    mobileSheet: true,
    trigger: (
      <Button type="button" variant="ghost" status="secondary" size="sm">
        退会する
      </Button>
    ),
    initialFocus: () => document.getElementById(inputId),
    closeButtonRef,
  } as const;

  if (!isReady) {
    return (
      <Modal {...modalProps} title="退会">
        {sessions === 'failed' ? (
          <div className={styles.loadError}>
            <Warning
              size={24}
              aria-hidden="true"
              className={styles.loadError_icon}
            />
            {/* 再試行がもう一度失敗したことも読み上げで伝わるよう、待つ間は文を入れ替える */}
            <p role="alert">
              {isLoading
                ? '読み込んでいます'
                : 'セッションを読み込めませんでした'}
            </p>
            <RetryButton
              variant="outline"
              status="secondary"
              loading={isLoading}
              onClick={load}
            />
          </div>
        ) : (
          <SkeletonStatus
            label="セッションを確認しています"
            className={styles.skeleton}
          >
            <Skeleton variant="rectangle" height={120} withA11y={false} />
            <Skeleton width="45%" height={16} withA11y={false} />
            <Skeleton variant="rectangle" height={52} withA11y={false} />
          </SkeletonStatus>
        )}
      </Modal>
    );
  }

  const cancelled = sessions.filter(({ willCancel }) => willCancel);
  const leaving = sessions.filter(({ willCancel }) => !willCancel);
  const hasCancelled = cancelled.length > 0;

  return (
    <Modal
      {...modalProps}
      role="alertdialog"
      title="退会しますか？"
      titleAddon={
        hasCancelled ? (
          <Badge size="xs" variant="error">
            中止 {cancelled.length}件
          </Badge>
        ) : null
      }
      bodyLabel="退会で変わること"
      dismissible={!isPending}
      showCloseButton={false}
      alert={error}
      pinned={
        <form id={formId} className={styles.field} onSubmit={handleFormSubmit}>
          <label id={labelId} htmlFor={inputId} className={styles.field_label}>
            確認のため「{WITHDRAWAL_CONFIRM_TEXT}」と入力してください
          </label>
          <Input
            {...register('typed')}
            id={inputId}
            aria-describedby={
              hasCancelled ? `${cancelledId} ${warningId}` : warningId
            }
            type="text"
            autoComplete="off"
            placeholder={WITHDRAWAL_CONFIRM_TEXT}
            readOnly={isPending}
          />
        </form>
      }
      footer={
        <>
          <ModalDismissButton
            disabled={isPending}
            onClick={() => setOpen(false)}
          >
            キャンセル
          </ModalDismissButton>
          <Button
            type="submit"
            form={formId}
            status="danger"
            size="md"
            loading={isPending}
            aria-disabled={!isConfirmed || undefined}
            aria-describedby={isConfirmed ? undefined : labelId}
          >
            退会する
          </Button>
        </>
      }
    >
      {hasCancelled ? (
        <WithdrawalCancelled
          sessions={cancelled}
          headingId={cancelledId}
          isPending={isPending}
        />
      ) : null}
      <WithdrawalEffects isHighlighted={!hasCancelled} warningId={warningId} />
      {leaving.length > 0 ? <WithdrawalLeaving sessions={leaving} /> : null}
    </Modal>
  );
};
