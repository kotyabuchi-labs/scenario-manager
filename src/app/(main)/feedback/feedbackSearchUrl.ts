import type { loadFeedbackSearchParams } from './searchParams';

export const FEEDBACK_PAGE_SIZE = 20;

/** 詳細へ引き継いだ検索条件から一覧の URL を組み立てる。 */
export const buildFeedbackIndexHref = (search: string) =>
  search ? (`/feedback?${search.slice(1)}` as const) : '/feedback';

/** 一覧の検索条件を詳細の URL に引き継ぐ。 */
export const buildFeedbackDetailHref = (feedbackId: string, search: string) =>
  `/feedback/${feedbackId}${search}` as const;

/** preload とクライアントの検索で共通の API URL を使う。 */
export const buildFeedbackSearchUrl = (
  {
    category,
    mine,
    q,
    sort,
    statuses,
  }: Awaited<ReturnType<typeof loadFeedbackSearchParams>>,
  offset: number,
) => {
  const query = new URLSearchParams({
    statuses: statuses.join(','),
    sort,
    limit: String(FEEDBACK_PAGE_SIZE),
    offset: String(offset),
  });
  if (category) query.set('category', category);
  if (mine) query.set('mine', 'true');
  if (q) query.set('q', q);
  return `/api/feedback/search?${query}`;
};
