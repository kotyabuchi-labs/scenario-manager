import { notFound, redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { getCurrentUserId } from '../../../adapter';
import { isSessionManager } from '../../../participantAdapter';
import {
  canConfirmScheduleInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { getAvailabilityWorkspaceData } from '../availability/adapter';
import { ScheduleConfirmContent } from './_components/ScheduleConfirmContent';
import { confirmScheduleTimeBlocksAction } from './actions';
import { getScheduleRecommendations } from './adapter';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { LoginRequired } from '@/components/blocks/AuthPrompt';

import type { AvailabilityTimeBlockInput } from '../availability/interface';

export const metadata = {
  title: '日程確定',
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ detailReturnTo?: string | string[] }>;
};

export default async function ScheduleConfirmPage({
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
        message="日程を確定するにはログインが必要です"
      />
    );
  }

  const isManager = await isSessionManager(id, currentUserId);
  if (!isManager) {
    redirect(detailReturnTo);
  }

  const phasesResult = await getSchedulingPhases(id);
  if (!phasesResult.success) {
    notFound();
  }
  if (!canConfirmScheduleInCurrentPhase(phasesResult.data.sessionPhase)) {
    redirect(detailReturnTo);
  }

  const [workspaceResult, recommendationsResult] = await Promise.all([
    getAvailabilityWorkspaceData(id, currentUserId),
    getScheduleRecommendations(id),
  ]);

  if (!workspaceResult.success) {
    notFound();
  }
  if (!recommendationsResult.success) {
    notFound();
  }

  async function confirmTimeBlocksServerAction(
    timeBlocks: AvailabilityTimeBlockInput[],
  ) {
    'use server';
    return confirmScheduleTimeBlocksAction(id, { timeBlocks });
  }

  return (
    <ScheduleConfirmContent
      workspaceData={workspaceResult.data}
      cancelHref={detailReturnTo}
      recommendationGroups={recommendationsResult.data}
      onConfirmTimeBlocks={confirmTimeBlocksServerAction}
    />
  );
}
