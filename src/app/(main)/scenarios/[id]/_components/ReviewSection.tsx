'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowsDownUp,
  CaretDown,
  FileText,
  PencilSimple,
  Warning,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { REVIEW_SORT_OPTIONS } from '../interface';
import { PlayedConfirmDialog } from './PlayedConfirmDialog';
import { ReviewFormDialog } from './ReviewFormDialog';
import { SectionLoadError } from './SectionLoadError';
import * as styles from './styles';
import { useOwnReview } from './useOwnReview';
import { useScenarioReviews } from './useScenarioReviews';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { ReviewCard } from '@/components/blocks/ReviewCard';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Select } from '@/components/elements/select';
import { Switch } from '@/components/elements/switch';
import { underlineLabel } from '@/styles/interaction';

import type {
  ReviewPage,
  ReviewSortOption,
  ReviewWithUser,
} from '../interface';

type ReviewSectionProps = {
  headingId: string;
  /** 新着順の1ページ目。読み込めなかったときは null */
  firstPage: ReviewPage | null;
  currentUserId?: string;
  scenarioId: string;
  scenarioName: string;
  /** 読み込めなかったときは null */
  isPlayed: boolean | null;
  /** 投稿済みか。読み込めなかったときは null */
  hasOwnReview: boolean | null;
  /** レビューの保存を待つ間、プレイ済みにした表示にする */
  onMarkPlayed: () => void;
};

const STORAGE_KEY_PREFIX = 'hiddenReviews_';

const REVIEW_SORT_LABELS: Record<ReviewSortOption, string> = {
  newest: '新着順',
  rating_high: '高評価順',
  rating_low: '低評価順',
};
const REVIEW_SORT_ITEMS = REVIEW_SORT_OPTIONS.map((value) => ({
  label: REVIEW_SORT_LABELS[value],
  value,
}));

const isReviewSortOption = (value: string): value is ReviewSortOption =>
  REVIEW_SORT_ITEMS.some((item) => item.value === value);

/** シナリオのレビューを並び替え、表示状態を切り替える。 */
export const ReviewSection = ({
  headingId,
  firstPage,
  currentUserId,
  scenarioId,
  scenarioName,
  isPlayed,
  hasOwnReview,
  onMarkPlayed,
}: ReviewSectionProps) => {
  const {
    sort,
    selectSort,
    reviews,
    totalCount,
    pendingChange,
    previewChange,
    saveChange,
    hasMore,
    isReloading,
    isLoadingMore,
    hasLoadError,
    loadMore,
    retry,
  } = useScenarioReviews(scenarioId, firstPage);
  const submitRef = useRef<HTMLButtonElement>(null);
  const {
    canWrite,
    isPending,
    dialog,
    form,
    error,
    write,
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
    isLoaded: !isNil(firstPage),
    currentUserId,
    hasOwnReview,
    isPlayed,
    reviews,
    pendingChange,
    previewChange: (change) => previewChange(change),
    saveChange: (change) => saveChange(change),
    onMarkPlayed: () => onMarkPlayed(),
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const writeButtonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** 直前の切り替え。removedIndex は、非表示にして消えたカードの位置（消えないときは null） */
  const lastToggleRef = useRef<{ removedIndex: number | null } | null>(null);
  const loadButtonRef = useRef<HTMLButtonElement>(null);
  /** 続きか読み込み直しのボタンを押したときに、並んでいたカードの数 */
  const loadedFromRef = useRef<number | null>(null);
  /** 削除を確定したレビューが並んでいた位置 */
  const deletedIndexRef = useRef<number | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [hiddenReviewIds, setHiddenReviewIds] = useState<Set<string>>(
    new Set(),
  );

  const focusCard = (index: number) => {
    const card = listRef.current?.children[index];
    if (card instanceof HTMLElement) card.focus();
    else headingRef.current?.focus();
  };

  // localStorageから非表示レビューを読み込む
  useEffect(() => {
    const storageKey = `${STORAGE_KEY_PREFIX}${scenarioId}`;
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as string[];
        setHiddenReviewIds(new Set(parsed));
      } catch {
        // パースエラーは無視
      }
    }
  }, [scenarioId]);

  // 切り替えを画面に反映したあとに、非表示レビューをlocalStorageに保存し、フォーカスを移す。
  useEffect(() => {
    const lastToggle = lastToggleRef.current;
    if (isNil(lastToggle)) return;
    lastToggleRef.current = null;
    localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${scenarioId}`,
      JSON.stringify([...hiddenReviewIds]),
    );

    // 押したボタンがカードごと消えたときは、同じ位置に来た次のカードへ移す。
    if (isNil(lastToggle.removedIndex)) return;
    focusCard(lastToggle.removedIndex);
  });

  // 読み込みのボタンが消えたときは、足された最初のカードへ、まだ無ければ見出しへフォーカスを移す。
  useEffect(() => {
    const index = loadedFromRef.current;
    if (isNil(index) || isLoadingMore) return;
    loadedFromRef.current = null;
    if (isNil(loadButtonRef.current)) focusCard(index);
  });

  if (isNil(firstPage)) {
    return <SectionLoadError headingId={headingId} title="レビュー" />;
  }

  // ログインする前に自分のレビューを隠していても、自分のものは編集と削除ができるように出す。
  const isHiddenReview = ({ userId, userReviewId }: ReviewWithUser) =>
    userId !== currentUserId && hiddenReviewIds.has(userReviewId);
  const visibleReviews = reviews.filter(
    (review) => showHidden || !isHiddenReview(review),
  );

  const handleToggleHiddenReview = (reviewId: string) => {
    const next = new Set(hiddenReviewIds);
    const isRestoring = next.delete(reviewId);
    if (!isRestoring) next.add(reviewId);
    lastToggleRef.current = {
      removedIndex:
        isRestoring || showHidden
          ? null
          : visibleReviews.findIndex(
              ({ userReviewId }) => userReviewId === reviewId,
            ),
    };
    setHiddenReviewIds(next);
  };

  const findOwnIndex = () =>
    visibleReviews.findIndex(({ userId }) => userId === currentUserId);

  /**
   * 投稿したあとは「レビューを書く」が消えるので、投稿したレビューへ移す。
   * 投稿に失敗して開き直したフォームを閉じたときは、そのレビューも無いのでボタンへ戻す。
   */
  const handleFormClosed = () => {
    if (!isNil(form.userReviewId)) return;
    if (!canWrite) {
      focusCard(findOwnIndex());
      return;
    }
    const writeButton = writeButtonRef.current;
    if (writeButton instanceof HTMLElement) writeButton.focus();
  };

  const handleDelete = () => {
    // 続けて押したときは、もうカードが消えているので、最初の位置を残す
    deletedIndexRef.current ??= findOwnIndex();
    remove();
  };

  const handleDeleteDialogClosed = () => {
    const index = deletedIndexRef.current;
    if (isNil(index)) return;
    deletedIndexRef.current = null;
    focusCard(index);
  };

  const handleLoad = () => {
    loadedFromRef.current = visibleReviews.length;
    if (hasLoadError) retry();
    else loadMore();
  };

  return (
    <div className={styles.reviewSection}>
      <div className={styles.reviewSection_header}>
        <div className={styles.reviewSection_heading}>
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className={styles.reviewSection_title}
          >
            レビュー
          </h2>
          {isNil(totalCount) ? (
            <span className={styles.reviewSection_note}>
              件数を確認できませんでした
            </span>
          ) : (
            <Badge size="sm" variant="muted">
              {totalCount}
              <span className={styles.srOnly}>件</span>
            </Badge>
          )}
          <output className={styles.reviewSection_note}>
            {isReloading ? '読み込み中…' : null}
          </output>
          {canWrite ? (
            <Button
              ref={writeButtonRef}
              type="button"
              variant="subtle"
              status="primary"
              size="sm"
              className={`group ${styles.reviewSection_write}`}
              aria-disabled={isPending}
              onClick={write}
            >
              <PencilSimple size={16} aria-hidden="true" />
              <span className={underlineLabel}>レビューを書く</span>
            </Button>
          ) : null}
        </div>
        <div className={styles.reviewSection_controls}>
          <div className={styles.reviewSection_sort}>
            <Select
              items={REVIEW_SORT_ITEMS}
              value={[sort]}
              onValueChange={(details) => {
                const next = details.value[0];
                if (next && isReviewSortOption(next)) {
                  selectSort(next);
                }
              }}
              variant="subtle"
              prefix={<ArrowsDownUp size={14} aria-hidden="true" />}
              aria-label="コメントの並び順"
            />
          </div>
          <Switch
            checked={showHidden}
            onCheckedChange={(details) => setShowHidden(details.checked)}
          >
            非表示コメントを表示
          </Switch>
        </div>
      </div>

      {reviews.length === 0 && !hasLoadError ? (
        <div className={styles.section_empty}>
          <p className={styles.section_emptyText}>
            <FileText size={14} aria-hidden="true" />
            まだレビューがありません。最初の感想を書いてみませんか？
          </p>
        </div>
      ) : (
        <div
          ref={listRef}
          className={styles.reviewSection_list}
          aria-busy={isReloading}
        >
          {visibleReviews.map((review) => (
            <ReviewCard
              key={review.userReviewId}
              header={{
                kind: 'author',
                user: review.user,
                role: review.role,
              }}
              review={review}
              isHidden={isHiddenReview(review)}
              isOwn={currentUserId === review.userId}
              onToggleHidden={() =>
                handleToggleHiddenReview(review.userReviewId)
              }
              isBusy={isPending}
              onEdit={() => edit(review)}
              onDelete={() => confirmDelete(review.userReviewId)}
            />
          ))}
        </div>
      )}

      {hasLoadError || hasMore ? (
        <div className={styles.loadMore}>
          {hasLoadError ? (
            <p role="alert" className={styles.reviewSection_errorText}>
              <Warning size={14} aria-hidden="true" />
              読み込めませんでした
            </p>
          ) : null}
          <Button
            ref={loadButtonRef}
            type="button"
            variant="subtle"
            status="secondary"
            size="sm"
            onClick={handleLoad}
            loading={isLoadingMore}
            loadingText="読み込み中…"
          >
            {hasLoadError ? (
              'もう一度読み込む'
            ) : (
              <>
                もっと見る <CaretDown size={14} aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      ) : null}

      <ReviewFormDialog
        key={form.formKey}
        open={dialog?.type === 'form' || dialog?.type === 'played'}
        onClose={() => closeDialog()}
        scenarioName={scenarioName}
        isEditing={!isNil(form.userReviewId)}
        initialValues={form.values}
        onSubmit={(values) => submit(values)}
        error={error}
        submitRef={submitRef}
        onExitComplete={() => handleFormClosed()}
      />
      <PlayedConfirmDialog
        open={dialog?.type === 'played'}
        onClose={() => backToForm()}
        onPost={(isPlayedMarked) => post(isPlayedMarked)}
      />
      <ConfirmDialog
        tone="negative"
        open={dialog?.type === 'delete'}
        onOpenChange={(details) => {
          if (!details.open) closeDialog();
        }}
        title="レビューを削除しますか？"
        description="削除したレビューは元に戻せません。"
        confirmLabel="削除する"
        onConfirm={handleDelete}
        onExitComplete={handleDeleteDialogClosed}
      />
    </div>
  );
};
