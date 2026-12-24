'use client';

import { useOptimistic, useRef, useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { toggleVoteAction } from '../actions';
import { feedbackListKey } from '../feedbackQueries';
import { VOTE_FAILED_MESSAGE } from '../messages';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';

/**
 * 投票の楽観的更新ロジックを共通化するhook。
 * 失敗したら押す前の値に戻し、画面の上部で理由を知らせる。
 */
export const useVoteToggle = (
  feedbackId: string,
  initialHasVoted: boolean,
  initialVoteCount: number,
) => {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const { addMessage } = useSystemMessageActions();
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
          addMessage('danger', result.error.message);
          return;
        }
        // 投票前に開始した検索結果を破棄してから、確定値を再取得する。
        await queryClient.cancelQueries({ queryKey: feedbackListKey });
        await queryClient.invalidateQueries({ queryKey: feedbackListKey });
      } catch {
        addMessage('danger', VOTE_FAILED_MESSAGE);
      } finally {
        pendingRef.current = false;
      }
    });
  };

  return { ...optimistic, isPending, toggle };
};
