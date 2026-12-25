'use client';

import { CaretUp } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { isVotingOpen } from '../../helpers';
import { useVoteToggle } from '../../hooks/useVoteToggle';
import { VoteCount } from '../VoteCount';
import * as styles from './styles';

import type { FeedbackWithUser } from '../../interface';

type VoteButtonProps = {
  feedbackId: string;
  status: FeedbackWithUser['status'];
  /** 自分が投票したか。null は、取得できなかったことを表す */
  initialHasVoted: boolean | null;
  initialVoteCount: number;
  size?: 'default' | 'large';
};

/** 投票するボタン。終わった投稿と、自分の投票の状態が分からないときは、押せない票数にする。 */
export const VoteButton = ({
  feedbackId,
  status,
  initialHasVoted,
  initialVoteCount,
  size = 'default',
}: VoteButtonProps) => {
  const isLarge = size === 'large';
  const { hasVoted, voteCount, isPending, toggle } = useVoteToggle(
    feedbackId,
    initialHasVoted ?? false,
    initialVoteCount,
  );

  if (!isVotingOpen(status) || isNil(initialHasVoted)) {
    return <VoteCount count={initialVoteCount} size={size} />;
  }

  return (
    <button
      type="button"
      className={styles.voteButton({ size })}
      onClick={() => {
        // disabled にするとキーボード操作中のフォーカスが外れるので、送信中は押下だけを無視する
        if (!isPending) {
          toggle();
        }
      }}
      aria-disabled={isPending}
      aria-pressed={hasVoted}
      // 投票済みかどうかは aria-pressed で伝わるので、名前は状態で変えない
      aria-label="投票する"
    >
      <CaretUp size={isLarge ? 20 : 18} weight="bold" aria-hidden="true" />
      <span aria-live="polite" aria-atomic="true">
        {voteCount}
      </span>
      {isLarge ? (
        <span className={styles.voteButton_label} aria-hidden="true">
          {hasVoted ? '投票済み' : '投票'}
        </span>
      ) : null}
    </button>
  );
};
