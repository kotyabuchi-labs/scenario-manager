import { notFound, redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { getCurrentUserId } from '../../../adapter';
import { isSessionManager } from '../../../participantAdapter';
import {
  canSubmitAvailabilityInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { SubmitAvailabilityPageContent } from './_components/SubmitAvailabilityPageContent';
import { saveAvailabilityTimeBlocksAction } from './actions';
import { getAvailabilityWorkspaceData } from './adapter';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ParticipantStatuses } from '@/db/enum';
import { createDbClient } from '@/lib/supabase/server';

import type { AvailabilityTimeBlockInput } from './interface';

export const metadata = {
  title: 'スケジュールの提出',
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ detailReturnTo?: string | string[] }>;
};

const canViewAvailabilityPage = async (
  sessionId: string,
  userId: string,
): Promise<boolean> => {
  const dbClient = await createDbClient();

  const [{ data: participant }, isManager] = await Promise.all([
    dbClient
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
      .maybeSingle(),
    isSessionManager(sessionId, userId),
  ]);

  return !isNil(participant) || isManager;
};

export default async function AvailabilityPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const detailReturnTo = resolveSessionDetailReturnTo(
    query?.detailReturnTo,
    id,
  );
  if (!id) {
    notFound();
  }

  const currentUserId = await getCurrentUserId();
  if (isNil(currentUserId)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="スケジュールを提出するにはログインが必要です"
      />
    );
  }

  const hasPermission = await canViewAvailabilityPage(id, currentUserId);
  if (!hasPermission) {
    redirect(detailReturnTo);
  }

  const phasesResult = await getSchedulingPhases(id);
  if (!phasesResult.success) {
    notFound();
  }
  if (
    !canSubmitAvailabilityInCurrentPhase(
      phasesResult.data.sessionPhase,
      phasesResult.data.schedulePhase,
    )
  ) {
    redirect(detailReturnTo);
  }

  const workspaceResult = await getAvailabilityWorkspaceData(id, currentUserId);
  if (!workspaceResult.success) {
    notFound();
  }

  async function saveTimeBlocksServerAction(
    timeBlocks: AvailabilityTimeBlockInput[],
  ) {
    'use server';
    return saveAvailabilityTimeBlocksAction(id, { timeBlocks });
  }

  return (
    <SubmitAvailabilityPageContent
      workspaceData={workspaceResult.data}
      cancelHref={detailReturnTo}
      onSaveTimeBlocks={saveTimeBlocksServerAction}
    />
  );
}
