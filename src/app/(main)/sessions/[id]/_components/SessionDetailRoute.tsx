import { notFound } from 'next/navigation';

import { SessionNotFoundError } from '../adapter';
import { loadSessionDetailView } from '../viewModel';
import { SessionDetailContent } from './SessionDetailContent';

import { getTokyoDate } from '@/lib/sessionSchedule';

export const SessionDetailRoute = async ({ id }: { id: string }) => {
  const result = await loadSessionDetailView(id);
  if (!result.success) {
    if (result.error instanceof SessionNotFoundError) notFound();
    throw result.error;
  }
  return <SessionDetailContent {...result.data} today={getTokyoDate()} />;
};
