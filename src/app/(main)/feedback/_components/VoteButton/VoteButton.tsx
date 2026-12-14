'use client';

import { CaretUp } from '@phosphor-icons/react/ssr';

import { useVoteToggle } from '../../hooks/useVoteToggle';
import * as styles from './styles';

type VoteButtonProps = {
  feedbackId: string;
  initialHasVoted: boolean;
  initialVoteCount: number;
  size?: 'default' | 'large';
};

export const VoteButton = ({
  feedbackId,
  initialHasVoted,
  initialVoteCount,
  size = 'default',
}: VoteButtonProps) => {
  const isLarge = size === 'large';
  const { hasVoted, voteCount, isPending, toggle } = useVoteToggle(
    feedbackId,
    initialHasVoted,
    initialVoteCount,
  );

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
