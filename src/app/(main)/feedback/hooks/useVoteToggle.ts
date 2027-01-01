'use client';

import { useOptimistic, useRef, useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { setVoteAction } from '../actions';
import { feedbackListKey } from '../feedbackQueries';
import {
  VOTE_CLOSED_MESSAGE,
  VOTE_FAILED_MESSAGE,
  VOTE_UNCONFIRMED_MESSAGE,
} from '../messages';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired } from '@/lib/saveFailureMessage';

/**
 * 投票の楽観的更新ロジックを共通化するhook。
 * 失敗したら押す前の値に戻し、画面の上部で理由を知らせる。ログインが切れていたら、ログインの案内を開く。
 * 開いている間に投票が終わっていたら、一覧と詳細を取り直して押せない票数に変える。
 */
export const useVoteToggle = (
  feedbackId: string,
  initialHasVoted: boolean,
  initialVoteCount: number,
) => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const openAuthPrompt = useAuthPrompt();
  const operation = `vote:${feedbackId}`;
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
    clearOperation(operation);
    startTransition(async () => {
      try {
        setOptimistic('toggle');
        const result = await confirmRepeatableSave(() =>
          setVoteAction(feedbackId, !initialHasVoted),
        );
        if (isNil(result)) {
          addMessage('danger', VOTE_UNCONFIRMED_MESSAGE, operation);
          return;
        }
        if (!result.success && isLoginExpired(result.error)) {
          openAuthPrompt(
            createLoginExpiredRequest(VOTE_FAILED_MESSAGE, {
              isInputKept: false,
            }),
          );
          return;
        }
        if (!result.success) {
          addMessage('danger', result.error.message, operation);
          if (result.error.message !== VOTE_CLOSED_MESSAGE) return;
          router.refresh();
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
