import { notFound, redirect } from 'next/navigation';

import { SessionNotFoundError } from '../../[id]/adapter';
import { getSessionMetadata } from '../../[id]/sessionMetadata';
import { getSessionListPath } from '../../routeState';
import { EndedSessionDetailContent } from './_components/EndedSessionDetailContent';
import { loadEndedSessionView } from './viewModel';

import type { Metadata } from 'next';

type PageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  return getSessionMetadata(id, '過去のセッション');
}

export default async function SessionHistoryDetailPage({ params }: PageProps) {
  const { id } = await params;
  if (getSessionListPath(`/sessions/history/${id}`) !== '/sessions/history')
    notFound();

  const result = await loadEndedSessionView(id);
  if (!result.success) {
    if (result.error instanceof SessionNotFoundError) notFound();
    throw result.error;
  }
  if (result.data.kind === 'redirect') redirect(`/sessions/${id}`);

  return <EndedSessionDetailContent view={result.data.view} />;
}
