import { isNil } from 'ramda';

import { FeedbackDetail } from './_components/FeedbackDetail';
import { getFeedbackDetailViewModel } from './loadDetailViewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';

import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';

export const metadata: Metadata = {
  title: 'フィードバック詳細',
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function FeedbackDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const viewModel = await getFeedbackDetailViewModel(id, searchParams);

  if (isNil(viewModel)) {
    return (
      <LoginRequired
        title="フィードバック詳細"
        message="フィードバックの詳細を見るにはログインが必要です"
      />
    );
  }

  return <FeedbackDetail key={id} {...viewModel} />;
}
