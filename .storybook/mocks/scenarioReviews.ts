import { REVIEW_PAGE_SIZE } from '../../src/app/(main)/scenarios/[id]/interface';
import { waitForMockAction } from './actionDelay';

import type {
  ReviewPage,
  ReviewWithUser,
} from '../../src/app/(main)/scenarios/[id]/interface';

const isReviewsUrl = (url: string) =>
  /^\/api\/scenarios\/[^/]+\/reviews\?/.test(url);

/** 評価の無いレビューは最後に、同じ評価なら新しいものを先に並べる（adapter の getScenarioReviews と同じ順）。 */
const sortReviews = (reviews: ReviewWithUser[], sort: string | null) => {
  const byNewest = [...reviews].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  if (sort !== 'rating_high' && sort !== 'rating_low') return byNewest;
  const sign = sort === 'rating_high' ? -1 : 1;
  const rank = ({ rating }: ReviewWithUser) =>
    rating === null ? Number.POSITIVE_INFINITY : rating * sign;
  return byNewest.sort((a, b) => {
    const [left, right] = [rank(a), rank(b)];
    return left === right ? 0 : left - right;
  });
};

type MockScenarioReviewsOptions = {
  /** success は待ってから返す。pending は返さない。failed は失敗を返す。failedOnce は最初の1回だけ失敗を返す */
  mode?: 'success' | 'pending' | 'failed' | 'failedOnce';
};

/** Story で、レビューの並び替えと「もっと見る」の取得に、渡したレビューを返す。戻り値で元に戻す。 */
export const mockScenarioReviews = (
  reviews: ReviewWithUser[],
  { mode = 'success' }: MockScenarioReviewsOptions = {},
) => {
  const originalFetch = window.fetch;
  let hasFailed = false;
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!isReviewsUrl(url)) return originalFetch(input, init);
    if (mode === 'pending') return new Promise<Response>(() => undefined);
    await waitForMockAction();
    if (mode === 'failed' || (mode === 'failedOnce' && !hasFailed)) {
      hasFailed = true;
      return new Response(null, { status: 503 });
    }

    const params = new URLSearchParams(url.slice(url.indexOf('?')));
    const sorted = sortReviews(reviews, params.get('sort'));
    const start =
      sorted.findIndex(
        ({ userReviewId }) => userReviewId === params.get('afterId'),
      ) + 1;
    const end = start + REVIEW_PAGE_SIZE;
    return Response.json({
      reviews: sorted.slice(start, end),
      totalCount: reviews.length,
      hasMore: sorted.length > end,
    } satisfies ReviewPage);
  };
  return () => {
    window.fetch = originalFetch;
  };
};
