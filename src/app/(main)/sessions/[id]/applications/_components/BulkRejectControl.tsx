'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as fieldStyles from '../../_components/styles';
import { ORGANIZER_MESSAGE_MAX_LENGTH } from '../../schema';
import { rejectAllApplicationsAction } from '../actions';
import {
  type BulkRejectValues,
  bulkRejectSchema,
  parseBulkRejectDraft,
} from '../schema';
import * as styles from '../styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Textarea } from '@/components/elements/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

type BulkRejectControlProps = {
  sessionId: string;
  /** 承認待ちの件数。応答を待つ間は 0 になり、ボタンを隠す */
  pendingCount: number;
  /**
   * 1件ずつの承認・拒否の応答を待っているか。
   * 承認に失敗した申請が承認待ちに戻り、確かめた件数に無いまま拒否されるので、その間は始めさせない
   */
  isReviewing: boolean;
  /** 送る直前。前の失敗の表示を消す（transition の中では、応答が届くまで消えない） */
  onSubmitStart: () => void;
  /** 送る直前。承認待ちを一覧から外す（楽観的更新なので transition の中で呼ぶ） */
  onStart: () => void;
  onSucceeded: (message: string) => void;
  onFailed: (message: string) => void;
};

/** 承認待ちの申請をまとめて拒否するボタンと、理由を書く確認。 */
export const BulkRejectControl = ({
  sessionId,
  pendingCount,
  isReviewing,
  onSubmitStart,
  onStart,
  onSucceeded,
  onFailed,
}: BulkRejectControlProps) => {
  const reasonId = useId();
  const countId = `${reasonId}-count`;
  const errorId = `${reasonId}-error`;
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  // 閉じる動きの途中で「0 件」に変わらないよう、開いたときの件数を出す
  const [targetCount, setTargetCount] = useState(pendingCount);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BulkRejectValues>({
    resolver: zodResolver(bulkRejectSchema),
    defaultValues: { reason: '' },
  });
  const reasonLength = useWatch({ control, name: 'reason' }).length;

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-bulk-reject:${sessionId}`,
    parse: parseBulkRejectDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      setTargetCount(pendingCount);
      setIsOpen(pendingCount > 0);
    },
  });

  const handleOpen = () => {
    if (isReviewing) return;
    setTargetCount(pendingCount);
    setIsOpen(true);
  };

  const onSubmit = (values: BulkRejectValues) => {
    if (isPending) return;
    setIsOpen(false);
    onSubmitStart();
    startTransition(async () => {
      onStart();
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(values),
        (isResend) => rejectAllApplicationsAction(sessionId, values, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        onFailed(unconfirmedMessage('承認待ちの申請を拒否できた'));
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(
          '承認待ちの申請を拒否できませんでした',
          values,
          openButtonRef,
        );
        return;
      }
      if (!result.success) {
        onFailed(result.error.message);
        return;
      }
      removeDraft();
      markSessionListsDirty();
      reset();
      onSucceeded(
        result.data > 0
          ? `${result.data} 件の申請を拒否しました`
          : '承認待ちの申請を拒否しました',
      );
    });
  };

  return (
    <>
      {pendingCount > 0 ? (
        <Button
          ref={openButtonRef}
          type="button"
          size="sm"
          variant="subtle"
          status="secondary"
          className={`group ${styles.approval_bulkReject}`}
          aria-disabled={isReviewing || undefined}
          onClick={handleOpen}
        >
          <span className={underlineLabel}>承認待ちをすべて拒否する</span>
        </Button>
      ) : null}

      <ConfirmDialog
        tone="negative"
        open={isOpen}
        title={`承認待ち ${targetCount} 件をすべて拒否しますか？`}
        description="拒否したあとで取り消すことはできません。"
        confirmLabel="すべて拒否する"
        onOpenChange={({ open }) => setIsOpen(open)}
        onConfirm={() => void handleSubmit(onSubmit)()}
      >
        <div className={fieldStyles.dialog_field}>
          <div className={fieldStyles.dialog_labelRow}>
            <label htmlFor={reasonId} className={fieldStyles.dialog_label}>
              拒否の理由
            </label>
            <Badge
              size="xs"
              variant="muted"
              icon={<Bell size={12} aria-hidden="true" />}
            >
              申請者に通知
            </Badge>
          </div>
          <Textarea
            id={reasonId}
            {...register('reason')}
            rows={3}
            maxLength={ORGANIZER_MESSAGE_MAX_LENGTH}
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? `${countId} ${errorId}` : countId}
          />
          <p
            id={countId}
            className={fieldStyles.charCount({
              warning: reasonLength > ORGANIZER_MESSAGE_MAX_LENGTH,
            })}
          >
            {reasonLength} / {ORGANIZER_MESSAGE_MAX_LENGTH}文字
          </p>
          {errors.reason ? (
            <div id={errorId}>
              <FieldError error={errors.reason} />
            </div>
          ) : null}
        </div>
      </ConfirmDialog>
    </>
  );
};

export type { BulkRejectControlProps };
