import { useId } from 'react';
import { CaretUp } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { buildFeedbackDetailHref } from '../../feedbackSearchUrl';
import { getCategoryLabel, getStatusLabel } from '../../helpers';
import * as styles from './styles';

import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';

import type { Ref } from 'react';
import type { FeedbackWithUser } from '../../interface';

type FeedbackCompactRowProps = {
  feedback: Pick<
    FeedbackWithUser,
    'feedbackId' | 'title' | 'category' | 'status' | 'voteCount'
  >;
  listQuery: string;
  isSelected: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

/** 投稿の概要と、詳細へ移動するリンクを表示する。 */
export const FeedbackCompactRow = ({
  feedback,
  listQuery,
  isSelected,
  ref,
}: FeedbackCompactRowProps) => {
  const id = useId();
  const titleId = `${id}-title`;
  const categoryId = `${id}-category`;
  const statusId = `${id}-status`;
  const votesId = `${id}-votes`;

  return (
    <li>
      <Link
        ref={ref}
        href={buildFeedbackDetailHref(feedback.feedbackId, listQuery)}
        prefetch={false}
        aria-current={isSelected ? 'page' : undefined}
        aria-labelledby={titleId}
        aria-describedby={`${categoryId} ${statusId} ${votesId}`}
        className={browseCompactRow}
      >
        <BrowseCompactRowContent
          leading={
            <span className={styles.votes}>
              <CaretUp size={12} weight="bold" aria-hidden="true" />
              <strong aria-hidden="true">{feedback.voteCount}</strong>
              <span id={votesId} className={styles.srOnly}>
                投票 {feedback.voteCount}票
              </span>
            </span>
          }
          eyebrow={
            <span id={categoryId}>{getCategoryLabel(feedback.category)}</span>
          }
          title={<span id={titleId}>{feedback.title}</span>}
          summary={<span id={statusId}>{getStatusLabel(feedback.status)}</span>}
        />
      </Link>
    </li>
  );
};
