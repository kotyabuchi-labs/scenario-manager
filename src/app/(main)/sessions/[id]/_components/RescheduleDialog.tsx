'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarBlank } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil, partition } from 'ramda';

import { rescheduleSessionAction } from '../actions';
import { RESCHEDULE_FAILED_MESSAGE } from '../messages';
import {
  ORGANIZER_MESSAGE_MAX_LENGTH,
  type RescheduleValues,
  rescheduleSchema,
} from '../schema';
import { parseRescheduleDraft } from '../sessionFormDrafts';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Checkbox } from '@/components/elements/checkbox/checkbox';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { parseTimestamp } from '@/lib/dateTime';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import {
  formatSessionSchedule,
  toSessionSchedule,
} from '@/lib/sessionSchedule';

import type { SessionDetailView } from '../../interface';

type RescheduleDialogProps = {
  sessionId: string;
  /** 確定している日程 */
  timeBlocks: SessionDetailView['scheduleTimeBlocks'];
  /** 日程の行が無いセッションで表示する開催日 */
  scheduleDate: SessionDetailView['scheduleDate'];
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
};

const toScheduleLabels = (
  timeBlocks: RescheduleDialogProps['timeBlocks'],
  scheduleDate: RescheduleDialogProps['scheduleDate'],
) => toSessionSchedule(timeBlocks, scheduleDate).map(formatSessionSchedule);

/** 主催者が確定した日程を取り消し、参加者にスケジュールの見直しを頼むダイアログ */
export const RescheduleDialog = ({
  sessionId,
  timeBlocks,
  scheduleDate,
  open,
  onOpenChange,
}: RescheduleDialogProps) => {
  const formId = useId();
  const messageId = `${formId}-message`;
  const countId = `${messageId}-count`;
  const errorId = `${messageId}-error`;
  const noteId = `${formId}-note`;
  const messageRef = useRef<HTMLTextAreaElement>(null);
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
  } = useForm<RescheduleValues>({
    resolver: zodResolver(rescheduleSchema),
    defaultValues: { keptTimeBlockIds: [], message: '' },
  });
  const { field: keptField } = useController({
    control,
    name: 'keptTimeBlockIds',
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-reschedule:${sessionId}`,
    parse: parseRescheduleDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  const { ref: registerMessageRef, ...messageField } = register('message');
  const messageLength = useWatch({ control, name: 'message' }).length;

  const now = Date.now();
  const [startedBlocks, upcomingBlocks] = partition(
    ({ startAt }) => parseTimestamp(startAt).getTime() <= now,
    timeBlocks,
  );
  const hasStarted = startedBlocks.length > 0;
  const cancelledLabels = toScheduleLabels(
    upcomingBlocks,
    hasStarted ? null : scheduleDate,
  );

  const handleClose = () => {
    if (isPending) return;
    onOpenChange({ open: false });
  };

  const handleExitComplete = () => {
    reset();
    setServerError(null);
  };

  const onSubmit = (data: RescheduleValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const values = {
        ...data,
        // 入力を戻すまでの間に無くなった日程は、画面で外せないので送らない
        keptTimeBlockIds: data.keptTimeBlockIds.filter((id) =>
          startedBlocks.some(
            ({ gameScheduleTimeBlockId }) => gameScheduleTimeBlockId === id,
          ),
        ),
      };
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(values),
        (isResend) => rescheduleSessionAction(sessionId, values, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('日程の再調整を始められた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(RESCHEDULE_FAILED_MESSAGE, data);
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      onOpenChange({ open: false });
      addMessage('success', '日程の再調整を始めました');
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
        loadingText="再調整を始めています..."
        form={formId}
        aria-describedby={noteId}
      >
        再調整を始める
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
      title="日程の再調整"
      size="md"
      dismissible={!isPending}
      // 遊んだ日を選ぶ欄があるときは、読み飛ばさないよう先頭から始める
      initialFocus={() => (hasStarted ? null : messageRef.current)}
      alert={serverError}
      footer={footer}
    >
      <form
        id={formId}
        onSubmit={handleSubmit(onSubmit)}
        className={styles.dialog_form}
        noValidate
      >
        {cancelledLabels.length > 0 ? (
          <div className={styles.dialog_field}>
            <h3 className={styles.dialog_label}>取り消す日程</h3>
            <ul className={styles.reschedule_dates}>
              {cancelledLabels.map((label) => (
                <li key={label} className={styles.reschedule_date}>
                  <CalendarBlank
                    size={18}
                    className={styles.reschedule_dateIcon}
                    aria-hidden
                  />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {hasStarted ? (
          <fieldset className={styles.reschedule_played}>
            <legend className={styles.dialog_label}>実際に遊んだ日</legend>
            {startedBlocks.map((block) => {
              const id = block.gameScheduleTimeBlockId;
              return (
                <Checkbox
                  key={id}
                  variant="card"
                  checked={keptField.value.includes(id)}
                  disabled={isPending}
                  onCheckedChange={({ checked }) =>
                    keptField.onChange(
                      checked === true
                        ? [...keptField.value, id]
                        : keptField.value.filter((kept) => kept !== id),
                    )
                  }
                >
                  <span className={styles.reschedule_playedDate}>
                    <span
                      className={styles.reschedule_playedLabel({
                        cancelled: !keptField.value.includes(id),
                      })}
                    >
                      {toScheduleLabels([block], null).join('')}
                    </span>
                    {keptField.value.includes(id) ? null : (
                      <Badge size="xs" variant="error">
                        取り消し
                      </Badge>
                    )}
                  </span>
                </Checkbox>
              );
            })}
          </fieldset>
        ) : null}
        <div className={styles.dialog_field}>
          <label htmlFor={messageId} className={styles.dialog_label}>
            参加者へのメッセージ
          </label>
          <Textarea
            id={messageId}
            {...messageField}
            ref={(node) => {
              messageRef.current = node;
              registerMessageRef(node);
            }}
            placeholder={
              hasStarted
                ? '例: 人数が揃わなかったため、別の日に延期します'
                : '例: 体調不良のため、別の日に変更させてください'
            }
            rows={3}
            maxLength={ORGANIZER_MESSAGE_MAX_LENGTH}
            readOnly={isPending}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={
              errors.message ? `${countId} ${errorId}` : countId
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
        <p id={noteId} className={styles.dialog_note}>
          提出済みのスケジュールを残したまま、参加者に見直しを依頼します。
        </p>
      </form>
    </Modal>
  );
};

export type { RescheduleDialogProps };
