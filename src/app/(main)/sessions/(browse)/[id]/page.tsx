import { notFound } from 'next/navigation';

import { SessionDetailRoute } from '../../[id]/_components/SessionDetailRoute';
import { getSessionMetadata } from '../../[id]/sessionMetadata';
import { getSessionListPath } from '../../routeState';

import type { Metadata } from 'next';

type PageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  return getSessionMetadata(id, 'セッション詳細');
}

export default async function SessionDetailPage({ params }: PageProps) {
  const { id } = await params;
  if (getSessionListPath(`/sessions/${id}`) !== '/sessions') notFound();
  return <SessionDetailRoute id={id} />;
}
