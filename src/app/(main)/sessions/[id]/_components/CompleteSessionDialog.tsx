'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SessionRecapFields } from '../../history/[id]/_components/SessionRecapFields';
import {
  parseSessionRecapDraft,
  type SessionRecapValues,
  sessionRecapSchema,
} from '../../history/[id]/schema';
import { ENDED_SESSION_SECTION_IDS } from '../../history/[id]/sections';
import { completeSessionAction } from '../actions';
import { ParticipantsOnlyBadge } from './ParticipantsOnlyBadge';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { systemColorStyle } from '@/lib/systemColor';

import type { SessionDetailView } from '../../interface';

type CompleteSessionDialogProps = {
  sessionId: string;
  expectedUpdatedAt: string;
  scenarioName: string;
  /** シナリオが決まっていて、レビューを書けるか */
  canReview: boolean;
  system?: NonNullable<SessionDetailView['scenario']>['system'] | undefined;
  scheduleLabel: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

/** 結果と振り返りとともにセッションを完了し、結果を同じダイアログに表示する。 */
export const CompleteSessionDialog = ({
  sessionId,
  expectedUpdatedAt,
  scenarioName,
  canReview,
  system,
  scheduleLabel,
  open,
  onOpenChange,
}: CompleteSessionDialogProps) => {
  const formId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [isComplete, setIsComplete] = useState(false);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<SessionRecapValues>({
    resolver: zodResolver(sessionRecapSchema),
    defaultValues: { result: '', body: '' },
  });
  const { handleSubmit, reset } = form;
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-complete:${sessionId}`,
    parse: parseSessionRecapDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  useEffect(() => {
    if (open && isComplete) closeButtonRef.current?.focus();
  }, [open, isComplete]);

  const handleClose = () => {
    // 完了の保存は、詳細の取り直しが終わるまで処理中のままになる。完了を表示したあとは待たずに閉じる。
    if (isComplete || !isPending) onOpenChange({ open: false });
  };

  const handleExitComplete = () => {
    reset();
    setServerError(null);
    setIsComplete(false);
  };

  const onSubmit = (data: SessionRecapValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(data),
        (isResend) =>
          completeSessionAction(sessionId, expectedUpdatedAt, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('セッションを完了にできた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin('セッションを完了にできませんでした', data);
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      setIsComplete(true);
    });
  };

  const confirmFooter = (
    <>
      <ModalDismissButton onClick={handleClose} disabled={isPending}>
        キャンセル
      </ModalDismissButton>
      <Button
        type="submit"
        status="primary"
        size="md"
        loading={isPending}
        loadingText="完了処理中..."
        form={formId}
        prefix={<CheckCircle size={16} weight="fill" aria-hidden />}
      >
        完了する
      </Button>
    </>
  );

  if (isComplete) {
    return (
      <Modal
        open={open}
        onOpenChange={handleClose}
        onExitComplete={handleExitComplete}
        title="完了"
        size="sm"
        initialFocus="close"
        closeButtonRef={closeButtonRef}
        footer={
          <div className={styles.dialog_success_actions}>
            {canReview ? (
              <LinkButton
                href={`/sessions/history/${sessionId}#${ENDED_SESSION_SECTION_IDS.review}`}
                status="primary"
              >
                レビューを書く
              </LinkButton>
            ) : null}
            <ModalDismissButton onClick={handleClose}>
              {canReview ? 'あとで' : '閉じる'}
            </ModalDismissButton>
          </div>
        }
      >
        <output className={styles.dialog_success_container}>
          <div className={styles.dialog_success_iconCircle} aria-hidden>
            <Check size={32} weight="bold" />
          </div>
          <p className={styles.dialog_success_title}>
            セッションが完了しました
          </p>
        </output>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) handleClose();
      }}
      onExitComplete={handleExitComplete}
      title="セッションを完了にする"
      initialFocus="field"
      showCloseButton={!isPending}
      closeOnEscape={!isPending}
      alert={serverError}
      footer={confirmFooter}
    >
      <form
        id={formId}
        onSubmit={handleSubmit(onSubmit)}
        className={styles.dialog_form}
      >
        <div
          className={styles.dialog_scenarioCard}
          // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
          style={systemColorStyle(system?.color)}
        >
          <div className={styles.dialog_scenarioCard_thumbnail} aria-hidden>
            <BookOpen size={22} />
          </div>
          <div className={styles.dialog_scenarioCard_info}>
            {!isNil(system) ? (
              <span className={styles.dialog_scenarioCard_system}>
                {system.name}
              </span>
            ) : null}
            <strong className={styles.dialog_scenarioCard_title}>
              {scenarioName}
            </strong>
            <span className={styles.dialog_scenarioCard_date}>
              <Calendar size={14} aria-hidden />
              {scheduleLabel}
            </span>
          </div>
        </div>

        <fieldset className={styles.dialog_recap}>
          <legend>
            <ParticipantsOnlyBadge />
          </legend>
          <FormProvider {...form}>
            <SessionRecapFields readOnly={isPending} />
          </FormProvider>
        </fieldset>
      </form>
    </Modal>
  );
};
