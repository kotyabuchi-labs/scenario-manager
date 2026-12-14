import { ScheduleWorkspaceSkeleton } from './_components/ScheduleWorkspaceSkeleton';

import { SkeletonStatus } from '@/components/elements/skeleton';

export default function SubmitAvailabilityLoading() {
  return (
    <SkeletonStatus label="スケジュールの提出を読み込み中">
      <ScheduleWorkspaceSkeleton mode="submit" />
    </SkeletonStatus>
  );
}
