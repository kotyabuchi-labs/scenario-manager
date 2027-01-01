'use client';

import {
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PencilSimple, Warning } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ParticipantsOnlyBadge } from '../../../[id]/_components/ParticipantsOnlyBadge';
import { useFocusOnSaveError } from '../../../[id]/_components/useFocusOnSaveError';
import * as detailStyles from '../../../[id]/styles';
import { updateSessionRecapAction } from '../actions';
import { RECAP_FAILED_MESSAGE } from '../messages';
import {
  isEmptyRecap,
  parseSessionRecapDraft,
  type SessionRecapValues,
  sessionRecapSchema,
} from '../schema';
import { ENDED_SESSION_SECTION_IDS } from '../sections';
import { SessionRecapCard } from './SessionRecapCard';
import { SessionRecapFields } from './SessionRecapFields';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

import type { SessionRecap } from '../interface';

type SessionRecapSectionProps = { sessionId: string; recap: SessionRecap };

/** 終わったセッションの結果と振り返り。主催者は、この場で書く・直す・空にすることができる。 */
export const SessionRecapSection = ({
  sessionId,
  recap: { result, body, canEdit },
}: SessionRecapSectionProps) => {
  const saved = { result, body };
  const titleId = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(saved);
  const [error, setError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditingRef = useRef(false);
  const saveButtonRef = useFocusOnSaveError(isPending, error);
  const form = useForm<SessionRecapValues>({
    resolver: zodResolver(sessionRecapSchema),
    defaultValues: saved,
  });
  const { handleSubmit, reset, setFocus } = form;
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-recap:${sessionId}`,
    parse: parseSessionRecapDraft,
    canRestore: canEdit,
    onRestore: (draft) => {
      reset(draft);
      setIsEditing(true);
    },
  });

  // 押したボタンが入力欄との入れ替わりで消えるので、代わりに出たほうへフォーカスを移す。
  useEffect(() => {
    if (wasEditingRef.current === isEditing) return;
    wasEditingRef.current = isEditing;
    if (isEditing) setFocus('result');
    // 保存を待つ間に別の場所へ移っていたら、引き戻さない
    else if (document.activeElement === document.body)
      editButtonRef.current?.focus();
  }, [isEditing, setFocus]);

  const handleEdit = () => {
    reset(saved);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setError(null);
    setIsEditing(false);
  };

  const onSubmit = (values: SessionRecapValues) => {
    setError(null);
    startTransition(async () => {
      setShown(values);
      const answer = await confirmRepeatableSave(() =>
        updateSessionRecapAction(sessionId, values),
      );
      if (isNil(answer)) {
        setError(unconfirmedMessage('振り返りを保存できた'));
        return;
      }
      if (answer.success) {
        removeDraft();
        setIsEditing(false);
        return;
      }
      if (isLoginExpired(answer.error)) {
        keepDraftForLogin(RECAP_FAILED_MESSAGE, values, saveButtonRef);
        return;
      }
      setError(answer.error.message);
    });
  };

  const isEmpty = isEmptyRecap(saved);

  return (
    <section
      id={ENDED_SESSION_SECTION_IDS.recap}
      className={styles.section_root}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className={detailStyles.sectionHeadingRow}>
        <h2 id={titleId} className={styles.section_title}>
          振り返り
        </h2>
        <ParticipantsOnlyBadge />
        {canEdit && !isEditing ? (
          <Button
            ref={editButtonRef}
            type="button"
            size="xs"
            variant="subtle"
            status="secondary"
            className={detailStyles.sectionAction}
            prefix={<PencilSimple size={16} aria-hidden="true" />}
            aria-label={isEmpty ? '振り返りを書く' : '振り返りを編集'}
            onClick={handleEdit}
          >
            <span className={underlineLabel}>{isEmpty ? '書く' : '編集'}</span>
          </Button>
        ) : null}
      </div>
      {/* 保存中は入力欄を閉じ、書いた内容の表示に替える（入力はフォームの状態に残る） */}
      {isEditing && !isPending ? (
        <Card padding="none" className={styles.recap_card}>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className={styles.recap_form}
            aria-labelledby={titleId}
          >
            <FormProvider {...form}>
              <SessionRecapFields />
            </FormProvider>
            {isNil(error) ? null : (
              <p role="alert" className={styles.review_error}>
                <Warning size={16} aria-hidden="true" />
                {error}
              </p>
            )}
            <div className={styles.review_actions}>
              <Button
                type="button"
                variant="subtle"
                status="secondary"
                size="md"
                onClick={handleCancel}
              >
                キャンセル
              </Button>
              <Button
                ref={saveButtonRef}
                type="submit"
                status="primary"
                size="md"
              >
                保存する
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <SessionRecapCard recap={shown} />
      )}
    </section>
  );
};

export type { SessionRecapSectionProps };
