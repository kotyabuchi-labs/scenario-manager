'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LockSimple, PencilSimple } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { updateMemoAction } from '../actions';
import { MEMO_FAILED_MESSAGE } from '../messages';
import { type SessionMemoValues, sessionMemoSchema } from '../schema';
import { parseMemoDraft } from '../sessionFormDrafts';
import * as styles from '../styles';
import { useFocusOnSaveError } from './useFocusOnSaveError';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Textarea } from '@/components/elements/textarea/textarea';
import { useFormDraft } from '@/hooks/useFormDraft';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

type GMNotesSectionProps = {
  memo: string | null;
  sessionId: string;
  showEditButton?: boolean;
};

export const GMNotesSection = ({
  memo,
  sessionId,
  showEditButton = false,
}: GMNotesSectionProps) => {
  const titleId = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [optimisticMemo, setOptimisticMemo] = useOptimistic(memo);
  const [serverError, setServerError] = useState<string | null>(null);
  const saveButtonRef = useFocusOnSaveError(isPending, serverError);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
  } = useForm<SessionMemoValues>({
    resolver: zodResolver(sessionMemoSchema),
    defaultValues: {
      memo: memo ?? '',
    },
  });

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-memo:${sessionId}`,
    parse: parseMemoDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      setIsEditing(true);
    },
  });

  const watchedMemo = watch('memo');

  const onSubmit = (data: SessionMemoValues) => {
    setServerError(null);

    startTransition(async () => {
      setOptimisticMemo(data.memo || null);
      try {
        const result = await updateMemoAction(sessionId, data.memo);
        if (result.success) markSessionListsDirty();
        if (!result.success && isLoginExpired(result.error)) {
          keepDraftForLogin(
            'GMメモを保存できませんでした',
            data,
            saveButtonRef,
          );
        } else if (!result.success) {
          setServerError(result.error.message);
        } else {
          removeDraft();
          setIsEditing(false);
          reset({ memo: data.memo });
        }
      } catch {
        setServerError(MEMO_FAILED_MESSAGE);
      }
    });
  };

  const handleCancel = () => {
    setIsEditing(false);
    setServerError(null);
    reset({ memo: memo ?? '' });
  };

  return (
    <section className={styles.detailSection} aria-labelledby={titleId}>
      <div className={styles.sectionHeadingRow}>
        <h2 id={titleId} className={styles.sectionTitle}>
          GMメモ
        </h2>
        <Badge
          size="xs"
          variant="muted"
          icon={<LockSimple size={12} aria-hidden="true" />}
        >
          主催者だけに表示
        </Badge>
        {showEditButton && !isEditing && (
          <Button
            type="button"
            size="xs"
            variant="subtle"
            status="secondary"
            className={styles.sectionAction}
            prefix={<PencilSimple size={16} aria-hidden="true" />}
            aria-label="GMメモを編集"
            onClick={() => setIsEditing(true)}
          >
            <span className={underlineLabel}>編集</span>
          </Button>
        )}
      </div>

      {/* 保存中は入力欄を閉じ、変えた値の表示に替える（入力はフォームの状態に残る） */}
      {isEditing && !isPending ? (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className={styles.memo_editForm}
        >
          <Textarea
            rows={6}
            aria-label="GMメモ"
            placeholder="例: 司書の名前は「ミナ」。次回は地下書庫から始める"
            {...register('memo')}
          />
          <FieldError error={errors.memo} />
          {!isNil(serverError) && (
            <p role="alert" className={styles.memo_editError}>
              {serverError}
            </p>
          )}
          <div className={styles.memo_editFooter}>
            <span className={styles.memo_editCharCount}>
              {watchedMemo.length} / 2000
            </span>
          </div>
          <div className={styles.memo_editActions}>
            <Button
              type="button"
              variant="ghost"
              status="secondary"
              size="md"
              onClick={handleCancel}
            >
              キャンセル
            </Button>
            <Button ref={saveButtonRef} type="submit" variant="solid" size="md">
              保存
            </Button>
          </div>
        </form>
      ) : (
        <p className={styles.memo_content}>
          {optimisticMemo || 'メモはありません'}
        </p>
      )}
    </section>
  );
};

export type { GMNotesSectionProps };
