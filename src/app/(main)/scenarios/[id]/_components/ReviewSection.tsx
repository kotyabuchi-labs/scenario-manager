'use client';

import { useEffect, useState } from 'react';
import {
  ArrowsDownUp,
  CaretDown,
  FileText,
  Sparkle,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SectionLoadError } from './SectionLoadError';
import * as styles from './styles';

import { ReviewCard } from '@/components/blocks/ReviewCard';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Select } from '@/components/elements/select';
import { Switch } from '@/components/elements/switch';

import type { ReviewSortOption, ReviewWithUser } from '../interface';

type ReviewSectionProps = {
  headingId: string;
  /** 読み込めなかったときは null */
  reviews: ReviewWithUser[] | null;
  totalCount: number;
  currentUserId?: string;
  scenarioId: string;
  /** 読み込めなかったときは null */
  isPlayed: boolean | null;
};

const STORAGE_KEY_PREFIX = 'hiddenReviews_';

const REVIEW_SORT_ITEMS: { label: string; value: ReviewSortOption }[] = [
  { label: '新着順', value: 'newest' },
  { label: '高評価順', value: 'rating_high' },
  { label: '低評価順', value: 'rating_low' },
];

const isReviewSortOption = (value: string): value is ReviewSortOption =>
  REVIEW_SORT_ITEMS.some((item) => item.value === value);

/** シナリオのレビューを並び替え、表示状態を切り替える。 */
export const ReviewSection = ({
  headingId,
  reviews,
  totalCount,
  currentUserId,
  scenarioId,
  isPlayed,
}: ReviewSectionProps) => {
  const [sortOption, setSortOption] = useState<ReviewSortOption>('newest');
  const [showHidden, setShowHidden] = useState(false);
  const [hiddenReviewIds, setHiddenReviewIds] = useState<Set<string>>(
    new Set(),
  );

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

  // 非表示レビューをlocalStorageに保存
  const saveHiddenReviews = (ids: Set<string>) => {
    const storageKey = `${STORAGE_KEY_PREFIX}${scenarioId}`;
    localStorage.setItem(storageKey, JSON.stringify([...ids]));
  };

  const handleToggleHiddenReview = (reviewId: string) => {
    const next = new Set(hiddenReviewIds);
    if (!next.delete(reviewId)) next.add(reviewId);
    setHiddenReviewIds(next);
    saveHiddenReviews(next);
  };

  if (isNil(reviews))
    return <SectionLoadError headingId={headingId} title="レビュー" />;

  const sortedReviews = [...reviews].sort((a, b) => {
    switch (sortOption) {
      case 'newest':
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      case 'rating_high':
        return (b.rating ?? 0) - (a.rating ?? 0);
      case 'rating_low':
        return (a.rating ?? 0) - (b.rating ?? 0);
      default:
        return 0;
    }
  });

  return (
    <div className={styles.reviewSection}>
      <div className={styles.reviewSection_header}>
        <div className={styles.reviewSection_heading}>
          <h2 id={headingId} className={styles.reviewSection_title}>
            レビュー
          </h2>
          <Badge size="sm" variant="muted">
            {totalCount}
            <span className={styles.srOnly}>件</span>
          </Badge>
        </div>
        <div className={styles.reviewSection_controls}>
          <div className={styles.reviewSection_sort}>
            <Select
              items={REVIEW_SORT_ITEMS}
              value={[sortOption]}
              onValueChange={(details) => {
                const next = details.value[0];
                if (next && isReviewSortOption(next)) {
                  setSortOption(next);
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

      {sortedReviews.length === 0 ? (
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
        <div className={styles.reviewSection_list}>
          {sortedReviews
            .filter(
              (review) =>
                showHidden || !hiddenReviewIds.has(review.userReviewId),
            )
            .map((review) => (
              <ReviewCard
                key={review.userReviewId}
                header={{
                  kind: 'author',
                  user: review.user,
                  role: review.role,
                  ...(currentUserId !== review.userId
                    ? {
                        onToggleHidden: () =>
                          handleToggleHiddenReview(review.userReviewId),
                      }
                    : {}),
                }}
                review={review}
                isHidden={hiddenReviewIds.has(review.userReviewId)}
              />
            ))}
        </div>
      )}

      {/* もっと見るボタン（今後のページネーション用） */}
      {totalCount > reviews.length && (
        <div className={styles.loadMore}>
          <Button variant="subtle" status="secondary" size="sm">
            もっと見る <CaretDown size={14} aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
};
