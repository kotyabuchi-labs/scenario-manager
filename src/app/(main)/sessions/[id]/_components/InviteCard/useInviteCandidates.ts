import { useCallback, useState, useTransition } from 'react';

import {
  getInviteCandidatesAction,
  type InviteCandidateLists,
} from '../../invite/actions';
import { INVITE_CANDIDATES_FAILED } from '../../invite/messages';

import { err } from '@/types/result';

const NO_CANDIDATES: InviteCandidateLists = {
  following: [],
  invitedUserIds: [],
};

/** 招待のダイアログを開いたときに、フォロー中の人と招待済みの利用者を読む。 */
export const useInviteCandidates = (sessionId: string) => {
  const [candidates, setCandidates] = useState(NO_CANDIDATES);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isLoading, startTransition] = useTransition();

  const load = useCallback(() => {
    setCandidates(NO_CANDIDATES);
    setFailureMessage(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof getInviteCandidatesAction>>;
      try {
        result = await getInviteCandidatesAction(sessionId);
      } catch {
        result = err({ message: INVITE_CANDIDATES_FAILED });
      }
      if (result.success) setCandidates(result.data);
      else setFailureMessage(result.error.message);
    });
  }, [sessionId]);

  return {
    following: candidates.following,
    invitedUserIds: candidates.invitedUserIds,
    failureMessage,
    isLoading,
    load,
  };
};
