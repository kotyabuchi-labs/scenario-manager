import { notFound, redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { isSessionManager } from '../../../participantAdapter';
import {
  canConfirmScheduleInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { getAvailabilityWorkspaceData } from '../availability/adapter';
import { ScheduleConfirmContent } from './_components/ScheduleConfirmContent';
import { confirmScheduleTimeBlocksAction } from './actions';
import { getScheduleRecommendations } from './adapter';

import { PermissionCheckError } from '@/app/(main)/sessions/_components/PermissionCheckError';
import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { getPageViewerId } from '@/lib/pageViewerId';

import type { AvailabilityTimeBlockInput } from '../availability/interface';
import type { LastSavedAt } from '../scheduleConflict';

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

  const currentUserId = await getPageViewerId();
  if (isNil(currentUserId)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="日程を確定するにはログインが必要です"
      />
    );
  }

  let isManager: boolean;
  try {
    isManager = await isSessionManager(id, currentUserId);
  } catch {
    return <PermissionCheckError />;
  }
  if (!isManager) {
    redirect(detailReturnTo);
  }

  const phasesResult = await getSchedulingPhases(id);
  // 取得の失敗を「見つからない」と区別し、sessions/error.tsx で再試行できるようにする
  if (!phasesResult.success) throw phasesResult.error;
  if (!canConfirmScheduleInCurrentPhase(phasesResult.data.sessionPhase)) {
    redirect(detailReturnTo);
  }

  const [workspaceResult, recommendationsResult] = await Promise.all([
    getAvailabilityWorkspaceData(id, currentUserId),
    getScheduleRecommendations(id),
  ]);

  if (!workspaceResult.success) throw workspaceResult.error;
  if (!recommendationsResult.success) throw recommendationsResult.error;

  async function confirmTimeBlocksServerAction(
    timeBlocks: AvailabilityTimeBlockInput[],
    lastSavedAt: LastSavedAt,
    isResend: boolean,
  ) {
    'use server';
    return confirmScheduleTimeBlocksAction(
      id,
      { timeBlocks, lastSavedAt },
      isResend,
    );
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
