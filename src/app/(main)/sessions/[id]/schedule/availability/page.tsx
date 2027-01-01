import { notFound, redirect } from 'next/navigation';
import { isNil } from 'ramda';

import {
  canSubmitAvailabilityInCurrentPhase,
  getSchedulingPhases,
} from '../../scheduleFlowGuards';
import { SubmitAvailabilityPageContent } from './_components/SubmitAvailabilityPageContent';
import { saveAvailabilityTimeBlocksAction } from './actions';
import { canSubmitAvailability, getAvailabilityWorkspaceData } from './adapter';

import { PermissionCheckError } from '@/app/(main)/sessions/_components/PermissionCheckError';
import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { getPageViewerId } from '@/lib/pageViewerId';

import type { LastSavedAt } from '../scheduleConflict';
import type { AvailabilityTimeBlockInput } from './interface';

export const metadata = {
  title: 'スケジュールの提出',
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ detailReturnTo?: string | string[] }>;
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

  const currentUserId = await getPageViewerId();
  if (isNil(currentUserId)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="スケジュールを提出するにはログインが必要です"
      />
    );
  }

  let hasPermission: boolean;
  try {
    hasPermission = await canSubmitAvailability(id, currentUserId);
  } catch {
    return <PermissionCheckError />;
  }
  if (!hasPermission) {
    redirect(detailReturnTo);
  }

  const phasesResult = await getSchedulingPhases(id);
  // 取得の失敗を「見つからない」と区別し、sessions/error.tsx で再試行できるようにする
  if (!phasesResult.success) throw phasesResult.error;
  if (
    !canSubmitAvailabilityInCurrentPhase(
      phasesResult.data.sessionPhase,
      phasesResult.data.schedulePhase,
    )
  ) {
    redirect(detailReturnTo);
  }

  const workspaceResult = await getAvailabilityWorkspaceData(id, currentUserId);
  if (!workspaceResult.success) throw workspaceResult.error;

  async function saveTimeBlocksServerAction(
    timeBlocks: AvailabilityTimeBlockInput[],
    lastSavedAt: LastSavedAt,
    isResend: boolean,
  ) {
    'use server';
    return saveAvailabilityTimeBlocksAction(
      id,
      { timeBlocks, lastSavedAt },
      isResend,
    );
  }

  return (
    <SubmitAvailabilityPageContent
      workspaceData={workspaceResult.data}
      cancelHref={detailReturnTo}
      onSaveTimeBlocks={saveTimeBlocksServerAction}
    />
  );
}
