import { ScheduleWorkspaceSkeleton } from '../availability/_components/ScheduleWorkspaceSkeleton';

import { SkeletonStatus } from '@/components/elements/skeleton';

export default function ScheduleConfirmLoading() {
  return (
    <SkeletonStatus label="日程の確定を読み込み中">
      <ScheduleWorkspaceSkeleton mode="confirm" />
    </SkeletonStatus>
  );
}
