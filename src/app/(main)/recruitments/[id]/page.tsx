import { notFound } from 'next/navigation';

import { getSessionListPath } from '../../sessions/routeState';
import { RecruitmentDetailRoute } from './_components/RecruitmentDetailRoute';

export default async function RecruitmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (getSessionListPath(`/recruitments/${id}`) !== '/recruitments') notFound();
  return <RecruitmentDetailRoute id={id} />;
}
