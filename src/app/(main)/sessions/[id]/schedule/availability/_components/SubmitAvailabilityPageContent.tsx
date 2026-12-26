import { SubmitAvailabilityWorkspace } from './SubmitAvailabilityWorkspace';

import { getUpcomingTimeBlocks } from '@/lib/availability/timeBlockUtils';

import type { ComponentProps } from 'react';
import type { AvailabilityWorkspaceData } from '../interface';

type SubmitAvailabilityPageContentProps = Omit<
  ComponentProps<typeof SubmitAvailabilityWorkspace>,
  'heading'
>;

const FIRST_SUBMISSION_GUIDE =
  '参加できる時間を出すと、GMが日程を決めやすくなります';

/** 再調整中は、前に出した時間帯がこれからも使えるかで、見直すか出し直すかを伝える */
const getGuide = ({
  isRescheduling,
  myAvailabilityTimeBlocks,
}: AvailabilityWorkspaceData): string => {
  if (!isRescheduling) return FIRST_SUBMISSION_GUIDE;
  if (myAvailabilityTimeBlocks.length === 0) {
    return `日程の再調整中です。${FIRST_SUBMISSION_GUIDE}`;
  }
  return getUpcomingTimeBlocks(myAvailabilityTimeBlocks).length > 0
    ? '日程の再調整中です。参加できる日時に変更があれば、直して保存してください'
    : '日程の再調整中です。前に提出した日時はすべて過ぎているので、新しいスケジュールを追加してください';
};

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
      description: getGuide(workspaceData),
    }}
  />
);
