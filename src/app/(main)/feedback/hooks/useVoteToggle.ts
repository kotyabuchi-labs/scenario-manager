'use client';

import { useOptimistic, useRef, useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { toggleVoteAction } from '../actions';
import { feedbackListKey } from '../feedbackQueries';

/**
 * 投票の楽観的更新ロジックを共通化するhook
 */
export const useVoteToggle = (
  feedbackId: string,
  initialHasVoted: boolean,
  initialVoteCount: number,
) => {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const pendingRef = useRef(false);
  const [optimistic, setOptimistic] = useOptimistic(
    { hasVoted: initialHasVoted, voteCount: initialVoteCount },
    (current, _action: 'toggle') => ({
      hasVoted: !current.hasVoted,
      voteCount: current.hasVoted
        ? Math.max(current.voteCount - 1, 0)
        : current.voteCount + 1,
    }),
  );

  const toggle = () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    startTransition(async () => {
      try {
        setOptimistic('toggle');
        const result = await toggleVoteAction(feedbackId);
        if (!result.success) {
          // 楽観的更新は transition 完了時に base state へ自動ロールバック
          throw result.error;
        }
        // 投票前に開始した検索結果を破棄してから、確定値を再取得する。
        await queryClient.cancelQueries({ queryKey: feedbackListKey });
        await queryClient.invalidateQueries({ queryKey: feedbackListKey });
      } finally {
        pendingRef.current = false;
      }
    });
  };

  return { ...optimistic, isPending, toggle };
};
