'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PaperPlaneTilt } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { applyToSessionAction } from '../actions';
import { APPLICATION_FAILED_MESSAGE } from '../messages';
import {
  type ParticipationRequestValues,
  participationRequestSchema,
} from '../schema';
import {
  applicationDraftName,
  parseParticipationDraft,
} from '../sessionFormDrafts';
import { getParticipantTypeOptions } from './participantTypeOptions';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { systemColorStyle } from '@/lib/systemColor';

import type { SessionDetailView } from '../../interface';

type ParticipationRequestDialogProps = {
  sessionId: string;
  scenarioName?: string | undefined;
  system?: NonNullable<SessionDetailView['scenario']>['system'] | undefined;
  hasKeeper: boolean;
  participantCount: number;
  scheduleLabel: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

const MESSAGE_MAX_LENGTH =
  participationRequestSchema.shape.applicationMessage.unwrap().maxLength ?? 200;

/** 希望する参加枠と一言メッセージを送る。 */
export const ParticipationRequestDialog = ({
  sessionId,
  scenarioName,
  system,
  hasKeeper,
  participantCount,
  scheduleLabel,
  open,
  onOpenChange,
}: ParticipationRequestDialogProps) => {
  const formId = useId();
  const messageId = `${formId}-message`;
  const messageCountId = `${messageId}-count`;
  const messageErrorId = `${messageId}-error`;
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ParticipationRequestValues>({
    resolver: zodResolver(participationRequestSchema),
    defaultValues: {
      participantType: 'PLAYER',
      applicationMessage: '',
    },
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: applicationDraftName(sessionId),
    parse: parseParticipationDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  const messageLength =
    useWatch({ control, name: 'applicationMessage' })?.length ?? 0;

  const handleOpenChange = (details: { open: boolean }) => {
    if (!details.open && !isPending) onOpenChange(details);
  };

  const handleExitComplete = () => {
    reset();
    setServerError(null);
  };

  const onSubmit = (data: ParticipationRequestValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(data),
        (isResend) => applyToSessionAction(sessionId, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('参加を申請できた'));
        return;
      }
      if (result.success) {
        removeDraft();
        markSessionListsDirty();
        reset();
        onOpenChange({ open: false });
      } else if (isLoginExpired(result.error)) {
        keepDraftForLogin(APPLICATION_FAILED_MESSAGE, data);
      } else {
        setServerError(result.error.message);
      }
    });
  };

  const memberLabel = `現${participantCount}人${hasKeeper ? '' : '（GM募集中）'}`;

  return (
    <Modal
      size="md"
      open={open}
      onOpenChange={handleOpenChange}
      onExitComplete={handleExitComplete}
      showCloseButton={!isPending}
      closeOnEscape={!isPending}
      title="セッションに参加申請"
      alert={serverError}
      footer={
        <>
          <ModalDismissButton
            onClick={() => handleOpenChange({ open: false })}
            disabled={isPending}
          >
            キャンセル
          </ModalDismissButton>
          <Button
            type="submit"
            form={formId}
            size="md"
            status="primary"
            loading={isPending}
            loadingText="申請中..."
            prefix={<PaperPlaneTilt size={16} aria-hidden />}
          >
            申請を送る
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={handleSubmit(onSubmit)}
        className={styles.participationForm}
      >
        <div
          className={styles.participationSummary}
          // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
          style={systemColorStyle(system?.color)}
        >
          {!isNil(system) ? (
            <span className={styles.participationSummary_swatch} aria-hidden />
          ) : null}
          <div className={styles.participationSummary_info}>
            {!isNil(system) ? (
              <span className={styles.participationSummary_system}>
                {system.name}
              </span>
            ) : null}
            {!isNil(scenarioName) ? (
              <strong className={styles.participationSummary_title}>
                {scenarioName}
              </strong>
            ) : null}
            <span className={styles.participationSummary_schedule}>
              {memberLabel} ・ {scheduleLabel}
            </span>
          </div>
        </div>

        <div
          className={styles.participantTypeCards}
          role="radiogroup"
          aria-label="参加タイプ"
        >
          {getParticipantTypeOptions(hasKeeper).map((option) => {
            const optionId = `${formId}-${option.value}`;
            const labelId = `${optionId}-label`;
            const descriptionId = `${optionId}-description`;

            return (
              <label key={option.value} className={styles.participantTypeCard}>
                <input
                  type="radio"
                  value={option.value}
                  className={styles.participantTypeCard_radio}
                  aria-labelledby={labelId}
                  aria-describedby={
                    isNil(option.description) ? undefined : descriptionId
                  }
                  {...register('participantType')}
                />
                <span className={styles.participantTypeCard_content}>
                  <strong
                    id={labelId}
                    className={styles.participantTypeCard_title}
                  >
                    {option.label}として参加
                  </strong>
                  {isNil(option.description) ? null : (
                    <span
                      id={descriptionId}
                      className={styles.participantTypeCard_description}
                    >
                      {option.description}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
          <FieldError error={errors.participantType} />
        </div>

        <div className={styles.dialog_field}>
          <label htmlFor={messageId} className={styles.dialog_label}>
            一言メッセージ
          </label>
          <Textarea
            id={messageId}
            {...register('applicationMessage')}
            placeholder="例: エモクロアは3回目です。探索が好きなので楽しみにしています！"
            maxLength={MESSAGE_MAX_LENGTH}
            rows={3}
            aria-describedby={
              errors.applicationMessage
                ? `${messageCountId} ${messageErrorId}`
                : messageCountId
            }
            aria-invalid={Boolean(errors.applicationMessage)}
          />
          <span id={messageCountId} className={styles.charCount()}>
            {messageLength} / {MESSAGE_MAX_LENGTH}文字
          </span>
          {errors.applicationMessage ? (
            <div id={messageErrorId}>
              <FieldError error={errors.applicationMessage} />
            </div>
          ) : null}
        </div>
      </form>
    </Modal>
  );
};
