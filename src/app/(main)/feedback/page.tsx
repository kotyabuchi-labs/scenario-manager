import { preload } from 'react-dom';
import { isNil } from 'ramda';

import { buildFeedbackSearchUrl } from './feedbackSearchUrl';
import { getFeedbackAuth } from './getFeedbackAuth';
import { loadFeedbackSearchParams } from './searchParams';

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
  const { user } = await getFeedbackAuth();
  if (isNil(user)) return null;

  const params = await loadFeedbackSearchParams(searchParams);
  preload(buildFeedbackSearchUrl(params, 0), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
  return null;
}
