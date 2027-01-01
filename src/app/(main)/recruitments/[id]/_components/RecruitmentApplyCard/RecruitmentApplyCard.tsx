'use client';

import { useId, useOptimistic, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { RecruitmentApplyPending } from './RecruitmentApplyPending';
import * as styles from './styles';

import { getParticipantTypeOptions } from '@/app/(main)/sessions/[id]/_components/participantTypeOptions';
import { APPLICATION_FAILED_MESSAGE } from '@/app/(main)/sessions/[id]/messages';
import {
  type ParticipationRequestValues,
  participationRequestSchema,
} from '@/app/(main)/sessions/[id]/schema';
import {
  applicationDraftName,
  parseParticipationDraft,
} from '@/app/(main)/sessions/[id]/sessionFormDrafts';
import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { useAuthPrompt } from '@/components/blocks/AuthPrompt/authPromptContext';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { FieldError } from '@/components/elements/field-error/field-error';
import { RadioGroup } from '@/components/elements/radio-group/radio-group';
import { Textarea } from '@/components/elements/textarea/textarea';
import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionPhases,
} from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

import type { ReactNode } from 'react';
import type { CancelApplicationDialogProps } from '@/app/(main)/sessions/[id]/_components/CancelApplicationDialog';
import type { Enums } from '@/db/types';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';

export type RecruitmentApplyCardProps = {
  sessionId: CancelApplicationDialogProps['sessionId'];
  sessionPhase: Enums<'session_phase'>;
  hasKeeper: boolean;
  isLoggedIn: boolean;
  participantStatus: Enums<'participant_status'> | null | undefined;
  onApply: (
    values: ParticipationRequestValues,
    isResend: boolean,
  ) => Promise<Result<void, SaveFailure>>;
  onCancel: CancelApplicationDialogProps['onCancel'];
  /** カードと同じ承認待ちの状態を使って、周囲の本文も描画する。 */
  renderLayout?: (card: ReactNode, isPending: boolean) => ReactNode;
};

type FocusTarget = 'pendingHeading' | 'formHeading' | 'message';

const PENDING_STATUS = ParticipantStatuses.PENDING.value;
const MESSAGE_MAX_LENGTH =
  participationRequestSchema.shape.applicationMessage.unwrap().maxLength ??
  undefined;

/** 募集詳細で参加申請の入力と承認待ちの状態を表示する。 */
export const RecruitmentApplyCard = ({
  sessionId,
  sessionPhase,
  hasKeeper,
  isLoggedIn,
  participantStatus,
  onApply,
  onCancel,
  renderLayout = (card) => card,
}: RecruitmentApplyCardProps) => {
  const headingId = useId();
  const messageId = useId();
  const openAuthPrompt = useAuthPrompt();
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<FocusTarget | null>(null);
  const unconfirmedKey = useRef<string | null>(null);
  const [isApplying, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [application, setApplication] = useState({
    sessionId,
    initialStatus: participantStatus,
    status: participantStatus,
  });

  // 更新したサーバーの状態が届くまでは、成功した操作を表示に反映する。
  if (
    application.sessionId !== sessionId ||
    application.initialStatus !== participantStatus
  ) {
    setApplication({
      sessionId,
      initialStatus: participantStatus,
      status: participantStatus,
    });
  }

  const [optimisticStatus, setOptimisticStatus] = useOptimistic(
    application.status,
  );
  const isPending = optimisticStatus === PENDING_STATUS;
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ParticipationRequestValues>({
    resolver: zodResolver(participationRequestSchema),
    defaultValues: {
      participantType: ParticipantTypes.PLAYER.value,
      applicationMessage: '',
    },
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: applicationDraftName(sessionId),
    parse: parseParticipationDraft,
    onRestore: (draft) => reset(draft, { keepDefaultValues: true }),
  });

  const options = getParticipantTypeOptions(hasKeeper);
  const participantType = watch('participantType');
  const selectedType =
    options.find(({ value }) => value === participantType) ??
    ParticipantTypes.PLAYER;

  const focusRequestedElement = (
    target: FocusTarget,
    element: HTMLElement | null,
  ) => {
    if (nextFocus.current === target && !isNil(element)) {
      nextFocus.current = null;
      element.focus();
    }
  };

  const handleApplyError = (message: string) => {
    nextFocus.current = 'message';
    setServerError(message);
  };

  const handleApply = (values: ParticipationRequestValues) => {
    if (isApplying) return;

    if (!isLoggedIn) {
      openAuthPrompt({ message: '参加申請にはログインが必要です。' });
      return;
    }

    setServerError(null);
    nextFocus.current = 'pendingHeading';
    startTransition(async () => {
      setOptimisticStatus(PENDING_STATUS);
      const application = { ...values, participantType: selectedType.value };
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(application),
        (isResend) => onApply(application, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        handleApplyError(unconfirmedMessage('参加を申請できた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        // 案内のダイアログにフォーカスを渡す
        nextFocus.current = null;
        keepDraftForLogin(
          APPLICATION_FAILED_MESSAGE,
          application,
          submitButtonRef,
        );
        return;
      }
      if (!result.success) {
        handleApplyError(result.error.message);
        return;
      }

      removeDraft();
      startTransition(() => {
        setApplication((current) => ({ ...current, status: PENDING_STATUS }));
        reset();
      });
      markSessionListsDirty();
    });
  };

  const handleCancel: RecruitmentApplyCardProps['onCancel'] = async (
    id,
    values,
    isResend,
  ) => {
    const result = await onCancel(id, values, isResend);
    if (result.success) {
      if (sessionPhase === SessionPhases.RECRUITING.value) {
        nextFocus.current = 'formHeading';
      }
      setApplication((current) => ({ ...current, status: null }));
    }
    return result;
  };

  if (isPending) {
    return renderLayout(
      <RecruitmentApplyPending
        sessionId={sessionId}
        isApplying={isApplying}
        headingRef={(element) =>
          focusRequestedElement('pendingHeading', element)
        }
        onCancel={handleCancel}
      />,
      isPending,
    );
  }

  if (sessionPhase !== SessionPhases.RECRUITING.value) {
    return renderLayout(
      <Card asChild padding="none">
        <section className={styles.card} aria-labelledby={headingId}>
          <h2 id={headingId} className={styles.card_title}>
            募集を締め切りました
          </h2>
        </section>
      </Card>,
      isPending,
    );
  }

  const { ref: registerMessageRef, ...messageField } =
    register('applicationMessage');

  return renderLayout(
    <Card asChild padding="none">
      <section className={styles.card} aria-labelledby={headingId}>
        <div className={styles.card_heading}>
          <h2
            id={headingId}
            className={styles.card_title}
            tabIndex={-1}
            ref={(element) => focusRequestedElement('formHeading', element)}
          >
            参加を申請する
          </h2>
        </div>

        <form className={styles.card_form} onSubmit={handleSubmit(handleApply)}>
          {!isNil(serverError) && (
            <p className={styles.card_error} role="alert">
              {serverError}
            </p>
          )}
          <RadioGroup
            aria-label="参加タイプ"
            name="participantType"
            variant="card"
            orientation="vertical"
            items={options}
            value={selectedType.value}
            onValueChange={({ value }) => {
              const option = options.find((option) => option.value === value);
              if (!isNil(option)) setValue('participantType', option.value);
            }}
          />
          <FieldError error={errors.participantType} />

          <div className={styles.card_message}>
            <label className={styles.card_label} htmlFor={messageId}>
              GMへのメッセージ
            </label>
            <Textarea
              id={messageId}
              {...messageField}
              ref={(element) => {
                registerMessageRef(element);
                focusRequestedElement('message', element);
              }}
              placeholder="例: エモクロアは3回目です。探索が好きなので楽しみにしています！"
              maxLength={MESSAGE_MAX_LENGTH}
              rows={4}
              aria-invalid={Boolean(errors.applicationMessage)}
            />
            <FieldError error={errors.applicationMessage} />
          </div>
          <Button
            ref={submitButtonRef}
            type="submit"
            size="md"
            disabled={isSubmitting || isApplying}
          >
            {`${selectedType.label}として申請する`}
          </Button>
        </form>
      </section>
    </Card>,
    isPending,
  );
};
