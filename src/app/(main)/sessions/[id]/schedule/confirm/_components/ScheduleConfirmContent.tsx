import { ConfirmAvailabilityWorkspace } from '../../availability/_components/ConfirmAvailabilityWorkspace';
import { formatScheduleSubmissionSummary } from '../formatScheduleSubmissionSummary';

import type { ComponentProps } from 'react';

type ScheduleConfirmContentProps = Omit<
  ComponentProps<typeof ConfirmAvailabilityWorkspace>,
  'heading'
>;

/** 日程の確定ページの見出しと作業面を表示する。 */
export const ScheduleConfirmContent = ({
  cancelHref,
  onConfirmTimeBlocks,
  recommendationGroups,
  workspaceData,
}: ScheduleConfirmContentProps) => (
  <ConfirmAvailabilityWorkspace
    cancelHref={cancelHref}
    onConfirmTimeBlocks={onConfirmTimeBlocks}
    recommendationGroups={recommendationGroups}
    workspaceData={workspaceData}
    heading={{
      backHref: cancelHref,
      sessionName: workspaceData.sessionName,
      title: '日程を確定する',
      description: formatScheduleSubmissionSummary(workspaceData.members),
    }}
  />
);
