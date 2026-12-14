import { notFound, redirect } from 'next/navigation';

import { SessionNotFoundError } from '../../[id]/adapter';
import { getSessionListPath } from '../../routeState';
import { EndedSessionDetailContent } from './_components/EndedSessionDetailContent';
import { loadEndedSessionView } from './viewModel';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '過去のセッション',
};

export default async function SessionHistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
