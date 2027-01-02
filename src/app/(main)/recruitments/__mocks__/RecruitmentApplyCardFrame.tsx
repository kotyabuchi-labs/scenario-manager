import {
  RecruitmentApplyCard,
  useApplicationStatus,
} from '../[id]/_components/RecruitmentApplyCard';

import type {
  ApplicationStatus,
  RecruitmentApplyCardProps,
} from '../[id]/_components/RecruitmentApplyCard';

export type RecruitmentApplyCardFrameProps = Omit<
  RecruitmentApplyCardProps,
  'isPending' | 'onApplying' | 'onStatusChange'
> & { participantStatus: ApplicationStatus };

/** 募集詳細の本文の代わりに参加状態を持ち、申請カードだけを描く。 */
export const RecruitmentApplyCardFrame = ({
  participantStatus,
  ...props
}: RecruitmentApplyCardFrameProps) => {
  const { isPending, showPending, changeStatus } = useApplicationStatus({
    sessionId: props.sessionId,
    participantStatus,
  });

  return (
    <RecruitmentApplyCard
      {...props}
      isPending={isPending}
      onApplying={() => showPending()}
      onStatusChange={(status) => changeStatus(status)}
    />
  );
};
