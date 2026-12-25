'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowsDownUp,
  CaretDown,
  FileText,
  Sparkle,
  Warning,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { REVIEW_SORT_OPTIONS } from '../interface';
import { SectionLoadError } from './SectionLoadError';
import * as styles from './styles';
import { useScenarioReviews } from './useScenarioReviews';

import { ReviewCard } from '@/components/blocks/ReviewCard';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Select } from '@/components/elements/select';
import { Switch } from '@/components/elements/switch';

import type { ReviewPage, ReviewSortOption } from '../interface';

type ReviewSectionProps = {
  headingId: string;
  /** 新着順の1ページ目。読み込めなかったときは null */
  firstPage: ReviewPage | null;
  currentUserId?: string;
  scenarioId: string;
  /** 読み込めなかったときは null */
  isPlayed: boolean | null;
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
  isPlayed,
}: ReviewSectionProps) => {
  const {
    sort,
    selectSort,
    reviews,
    totalCount,
    hasMore,
    isReloading,
    isLoadingMore,
    hasLoadError,
    loadMore,
    retry,
  } = useScenarioReviews(scenarioId, firstPage);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** 直前の切り替え。removedIndex は、非表示にして消えたカードの位置（消えないときは null） */
  const lastToggleRef = useRef<{ removedIndex: number | null } | null>(null);
  const loadButtonRef = useRef<HTMLButtonElement>(null);
  /** 続きか読み込み直しのボタンを押したときに、並んでいたカードの数 */
  const loadedFromRef = useRef<number | null>(null);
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

  const visibleReviews = reviews.filter(
    ({ userReviewId }) => showHidden || !hiddenReviewIds.has(userReviewId),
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
          {isPlayed ? (
            <>
              <p className={styles.section_emptyText}>
                <Sparkle size={14} aria-hidden="true" />
                最初のレビュアーになりませんか？あなたの感想を共有してください！
              </p>
              <Button type="button" size="sm">
                レビューを書く
              </Button>
            </>
          ) : (
            <p className={styles.section_emptyText}>
              <FileText size={14} aria-hidden="true" />
              まだレビューがありません。
              {isNil(isPlayed) ? null : 'プレイしたら感想を書いてみましょう！'}
            </p>
          )}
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
              isHidden={hiddenReviewIds.has(review.userReviewId)}
              isOwn={currentUserId === review.userId}
              onToggleHidden={() =>
                handleToggleHiddenReview(review.userReviewId)
              }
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
    </div>
  );
};
