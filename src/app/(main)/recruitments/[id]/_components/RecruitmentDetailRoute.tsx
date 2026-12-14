import { notFound, redirect } from 'next/navigation';

import { RecruitmentDetailContent } from './RecruitmentDetailContent';

import {
  applyToSessionAction,
  cancelApplicationAction,
} from '@/app/(main)/sessions/[id]/actions';
import { SessionNotFoundError } from '@/app/(main)/sessions/[id]/adapter';
import { loadSessionDetailView } from '@/app/(main)/sessions/[id]/viewModel';
import { ParticipantStatuses } from '@/db/enum';

/** 閲覧者の参加状態に応じて募集詳細またはセッション詳細へ案内する。 */
export const RecruitmentDetailRoute = async ({ id }: { id: string }) => {
  const result = await loadSessionDetailView(id);
  if (!result.success) {
    if (result.error instanceof SessionNotFoundError) notFound();
    throw result.error;
  }

  const { session, currentUserId, userRole, participantStatus } = result.data;
  if (
    userRole === 'manager' ||
    participantStatus === ParticipantStatuses.CONFIRMED.value
  ) {
    redirect(`/sessions/${id}`);
  }

  return (
    <RecruitmentDetailContent
      session={session}
      currentUserId={currentUserId}
      participantStatus={participantStatus}
      onApply={applyToSessionAction.bind(null, id)}
      onCancel={cancelApplicationAction}
    />
  );
};
