import { SubmitAvailabilityWorkspace } from './SubmitAvailabilityWorkspace';

import type { ComponentProps } from 'react';

type SubmitAvailabilityPageContentProps = Omit<
  ComponentProps<typeof SubmitAvailabilityWorkspace>,
  'heading'
>;

export const SubmitAvailabilityPageContent = ({
  cancelHref,
  onSaveTimeBlocks,
  workspaceData,
}: SubmitAvailabilityPageContentProps) => (
  <SubmitAvailabilityWorkspace
    cancelHref={cancelHref}
    onSaveTimeBlocks={onSaveTimeBlocks}
    workspaceData={workspaceData}
    heading={{
      backHref: cancelHref,
      sessionName: workspaceData.sessionName,
      title: 'スケジュールの提出',
      ...(workspaceData.isRescheduling ? { badge: '日程の再調整中' } : {}),
    }}
  />
);
