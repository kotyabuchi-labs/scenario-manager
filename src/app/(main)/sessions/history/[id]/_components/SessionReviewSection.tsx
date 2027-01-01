'use client';

import { useEffect, useId, useOptimistic, useRef, useState } from 'react';
import { Warning } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ENDED_SESSION_SECTION_IDS } from '../sections';
import * as styles from './styles';

import {
  applyOwnReviewChange,
  type ReviewChange,
} from '@/app/(main)/scenarios/[id]/reviewChange';
import { ReviewCard } from '@/components/blocks/ReviewCard';
import {
  DeleteReviewDialog,
  PlayedConfirmDialog,
  ReviewForm,
  useOwnReview,
} from '@/components/blocks/ReviewEditor';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';

import type { OwnScenarioReview } from '../interface';

type SessionReviewSectionProps = {
  scenarioId: string;
  currentUserId: string;
  ownReview: OwnScenarioReview;
};

/** 遊んだシナリオに書いた自分のレビューか、書くためのフォームを表示する。 */
export const SessionReviewSection = ({
  scenarioId,
  currentUserId,
  ownReview,
}: SessionReviewSectionProps) => {
  const [savedReview, setSavedReview] = useState(ownReview.review);
  /** 保存を待つ間だけ、表示に重ねる操作 */
  const [pendingChange, setPendingChange] = useOptimistic<ReviewChange | null>(
    null,
  );
  const review = isNil(pendingChange)
    ? savedReview
    : applyOwnReviewChange(savedReview, pendingChange);
  const submitRef = useRef<HTMLButtonElement>(null);
  const {
    isPending,
    dialog,
    form,
    error,
    edit,
    confirmDelete,
    submit,
    post,
    remove,
    closeDialog,
    backToForm,
  } = useOwnReview({
    submitRef,
    scenarioId,
    sessionId: ownReview.sessionId,
    isLoaded: true,
    currentUserId,
    hasOwnReview: null,
    isPlayed: ownReview.isPlayed,
    reviews: isNil(savedReview) ? [] : [savedReview],
    pendingChange,
    previewChange: (change) => setPendingChange(change),
    saveChange: (change) =>
      setSavedReview((current) => applyOwnReviewChange(current, change)),
    // この画面には、プレイ済みの表示が無い
    onMarkPlayed: () => undefined,
  });
  const titleId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /** 確認のダイアログが閉じ終わったら、入れ替わった表示へフォーカスを移すか */
  const shouldMoveFocusRef = useRef(false);

  const isEditing = !isNil(form.userReviewId);
  const isFormShown = isNil(review) || dialog?.type === 'form';
  const wasFormShownRef = useRef(isFormShown);

  const focusShown = () => {
    const shown = isFormShown
      ? formRef.current
      : cardRef.current?.firstElementChild;
    if (shown instanceof HTMLElement) shown.focus();
  };

  // 完了のダイアログから来たときは、読み込みの表示を挟んでも、画面とフォーカスをこの節まで動かす。
  useEffect(() => {
    if (window.location.hash === `#${ENDED_SESSION_SECTION_IDS.review}`) {
      sectionRef.current?.scrollIntoView();
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // 押したボタンがフォームとカードの入れ替わりで消えるので、代わりに出たほうへフォーカスを移す。
  useEffect(() => {
    if (wasFormShownRef.current === isFormShown) return;
    wasFormShownRef.current = isFormShown;
    focusShown();
  });

  const handleDialogClosed = () => {
    if (!shouldMoveFocusRef.current) return;
    shouldMoveFocusRef.current = false;
    focusShown();
  };

  const handlePost = (isPlayedMarked: boolean) => {
    shouldMoveFocusRef.current = true;
    post(isPlayedMarked);
  };

  const handleDelete = () => {
    shouldMoveFocusRef.current = true;
    remove();
  };

  return (
    <section
      ref={sectionRef}
      id={ENDED_SESSION_SECTION_IDS.review}
      className={styles.section_root}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <h2 id={titleId} className={styles.section_title}>
        シナリオのレビュー
      </h2>
      <Card
        ref={formRef}
        padding="none"
        className={styles.review_form}
        role="group"
        aria-label={isEditing ? 'レビューを編集' : 'レビューを書く'}
        tabIndex={-1}
        hidden={!isFormShown}
      >
        <ReviewForm
          key={form.formKey}
          initialValues={form.values}
          onSubmit={(values) => submit(values)}
        >
          {isNil(error) ? null : (
            <p role="alert" className={styles.review_error}>
              <Warning size={16} aria-hidden="true" />
              {error}
            </p>
          )}
          <div className={styles.review_actions}>
            {isNil(review) ? null : (
              <Button
                type="button"
                variant="subtle"
                status="secondary"
                size="md"
                onClick={() => closeDialog()}
              >
                キャンセル
              </Button>
            )}
            <Button
              ref={submitRef}
              type="submit"
              status="primary"
              size="md"
              aria-disabled={isPending}
            >
              {isEditing ? '保存する' : '投稿する'}
            </Button>
          </div>
        </ReviewForm>
      </Card>
      {isNil(review) || isFormShown ? null : (
        <div ref={cardRef}>
          <ReviewCard
            header={{ kind: 'own' }}
            review={review}
            isOwn
            isBusy={isPending}
            onEdit={() => edit(review)}
            onDelete={() => confirmDelete(review.userReviewId)}
          />
        </div>
      )}
      <PlayedConfirmDialog
        open={dialog?.type === 'played'}
        onClose={() => backToForm()}
        onPost={handlePost}
        onExitComplete={handleDialogClosed}
      />
      <DeleteReviewDialog
        open={dialog?.type === 'delete'}
        onClose={() => closeDialog()}
        onDelete={handleDelete}
        onExitComplete={handleDialogClosed}
      />
    </section>
  );
};

export type { SessionReviewSectionProps };
