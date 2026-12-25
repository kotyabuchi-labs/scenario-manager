import { isNil } from 'ramda';

import type { ReviewPage, ReviewWithUser, UserReview } from './interface';
import type { ReviewFormValues } from './schema';

/** 自分のレビューへの操作。1人が1つのシナリオに持つレビューは1件なので、投稿者で見分ける。 */
type ReviewChange =
  | { type: 'create'; review: ReviewWithUser }
  | { type: 'update'; userId: string; values: ReviewFormValues }
  | { type: 'delete'; userId: string };

/** 自分のレビュー1件に、操作の結果を反映する。 */
export const applyOwnReviewChange = (
  review: UserReview | null,
  change: ReviewChange,
): UserReview | null => {
  if (change.type === 'create') return change.review;
  if (change.type === 'delete' || isNil(review)) return null;
  return { ...review, ...change.values };
};

/**
 * 読み込んだページに、操作の結果を反映する。
 * 反映済みのページに重ねても変わらないので、保存を待つ間の表示と保存後の表示の両方に使える。
 */
export const applyReviewChange = (
  pages: ReviewPage[],
  change: ReviewChange,
): ReviewPage[] => {
  const userId =
    change.type === 'create' ? change.review.userId : change.userId;
  const isListed = pages.some(({ reviews }) =>
    reviews.some((review) => review.userId === userId),
  );

  if (change.type === 'update') {
    return pages.map((page) => ({
      ...page,
      reviews: page.reviews.map((review) =>
        review.userId === userId ? { ...review, ...change.values } : review,
      ),
    }));
  }

  const isCreating = change.type === 'create';
  if (isCreating === isListed) return pages;
  return pages.map(({ reviews, totalCount, hasMore }, index) => ({
    reviews: isCreating
      ? index === 0
        ? [change.review, ...reviews]
        : reviews
      : reviews.filter((review) => review.userId !== userId),
    totalCount: isNil(totalCount) ? null : totalCount + (isCreating ? 1 : -1),
    hasMore,
  }));
};

export type { ReviewChange };
