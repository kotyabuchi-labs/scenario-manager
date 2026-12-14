import { notFound } from 'next/navigation';

import { SessionDetailRoute } from '../../[id]/_components/SessionDetailRoute';
import { getSessionListPath } from '../../routeState';

export const metadata = {
  title: 'セッション詳細',
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function SessionDetailPage({ params }: PageProps) {
  const { id } = await params;
  if (getSessionListPath(`/sessions/${id}`) !== '/sessions') notFound();
  return <SessionDetailRoute id={id} />;
}
