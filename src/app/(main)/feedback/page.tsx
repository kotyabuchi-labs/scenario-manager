import { buildFeedbackSearchUrl } from './feedbackSearchUrl';
import { getFeedbackViewer } from './getFeedbackViewer';
import { loadFeedbackSearchParams } from './searchParams';

import { InitialFetchPreload } from '@/components/elements/InitialFetchPreload';

import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';

export const metadata: Metadata = {
  title: 'みんなのフィードバック',
  description: 'フィードバック一覧',
};

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // 先読みは一覧を早く出すためだけのもの。確認できないことの表示は一覧に任せる
  const viewer = await getFeedbackViewer();
  if (!viewer.success) return null;

  const params = await loadFeedbackSearchParams(searchParams);
  return <InitialFetchPreload urls={[buildFeedbackSearchUrl(params, 0)]} />;
}
