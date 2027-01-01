'use client';

import { useOptimistic, useState } from 'react';

import { ParticipantStatuses } from '@/db/enum';

import type { Enums } from '@/db/types';

type ApplicationStatus = Enums<'participant_status'> | null | undefined;

type UseApplicationStatusOptions = {
  sessionId: string;
  /** サーバーから届いた、閲覧者の参加状態。 */
  participantStatus: ApplicationStatus;
};

/** 申請と取り消しを反映した参加状態。カードと周囲の本文が同じ状態を表示するために使う。 */
export const useApplicationStatus = ({
  sessionId,
  participantStatus,
}: UseApplicationStatusOptions) => {
  const [application, setApplication] = useState({
    sessionId,
    initialStatus: participantStatus,
    status: participantStatus,
  });

  // 更新したサーバーの状態が届くまでは、成功した操作を表示に反映する。
  if (
    application.sessionId !== sessionId ||
    application.initialStatus !== participantStatus
  ) {
    setApplication({
      sessionId,
      initialStatus: participantStatus,
      status: participantStatus,
    });
  }

  const [optimisticStatus, setOptimisticStatus] = useOptimistic(
    application.status,
  );
  return {
    isPending: optimisticStatus === ParticipantStatuses.PENDING.value,
    /** 送信の結果を待つ間だけ、承認待ちとして表示する。transition の中で呼ぶ。 */
    showPending: () => setOptimisticStatus(ParticipantStatuses.PENDING.value),
    changeStatus: (status: ApplicationStatus) =>
      setApplication((current) => ({ ...current, status })),
  };
};

export type { ApplicationStatus };
