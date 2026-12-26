import { notFound } from 'next/navigation';

import { getSessionMetadata } from '../../sessions/[id]/sessionMetadata';
import { getSessionListPath } from '../../sessions/routeState';
import { RecruitmentDetailRoute } from './_components/RecruitmentDetailRoute';

import type { Metadata } from 'next';

type PageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  return getSessionMetadata(id, '募集の詳細');
}

export default async function RecruitmentDetailPage({ params }: PageProps) {
  const { id } = await params;
  if (getSessionListPath(`/recruitments/${id}`) !== '/recruitments') notFound();
  return <RecruitmentDetailRoute id={id} />;
}
