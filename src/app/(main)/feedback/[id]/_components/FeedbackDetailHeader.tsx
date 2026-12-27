import { categoryMarker } from '../../_components/feedbackCategoryStyles';
import { feedbackStatusBadgeVariant } from '../../_components/feedbackStatusStyles';
import { VoteButton } from '../../_components/VoteButton';
import { getCategoryLabel, getStatusLabel } from '../../helpers';
import * as styles from './styles';

import { browseDetailTitle } from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { FeedbackPriorities } from '@/db/enum';
import { formatCompactDateJst } from '@/lib/formatters';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

import type { FeedbackDetail } from '../../interface';

type FeedbackDetailHeaderProps = {
  feedback: Pick<
    FeedbackDetail,
    | 'feedbackId'
    | 'voteCount'
    | 'hasVoted'
    | 'status'
    | 'category'
    | 'priority'
    | 'title'
    | 'user'
    | 'createdAt'
    | 'updatedAt'
  >;
  headingId: string;
  isModerator: boolean;
};

/** 投稿タイトルの横に投票と、閲覧者に応じた投稿の属性を表示する。 */
export const FeedbackDetailHeader = ({
  feedback,
  headingId,
  isModerator,
}: FeedbackDetailHeaderProps) => {
  const { status, category, priority, title, user, createdAt, updatedAt } =
    feedback;

  return (
    <header className={styles.detailHeader}>
      <VoteButton
        feedbackId={feedback.feedbackId}
        status={status}
        initialHasVoted={feedback.hasVoted}
        initialVoteCount={feedback.voteCount}
        size="large"
      />
      <div className={styles.detailHeader_copy}>
        <div className={styles.detailHeader_badges}>
          <Badge variant={feedbackStatusBadgeVariant[status]}>
            {getStatusLabel(status)}
          </Badge>
          <span className={styles.detailHeader_category}>
            <span aria-hidden="true" className={categoryMarker({ category })} />
            {getCategoryLabel(category)}
          </span>
          {isModerator && priority ? (
            <Badge variant="error">
              優先度 {FeedbackPriorities[priority].label}
            </Badge>
          ) : null}
        </div>
        <h1 id={headingId} className={browseDetailTitle}>
          {title}
        </h1>
        <div className={styles.detailHeader_metadata}>
          <span>{user.nickname}</span>
          <span>
            <time dateTime={createdAt}>
              {formatCompactDateJst(withUtcOffsetFallback(createdAt))}
            </time>
            に投稿
          </span>
          <span>
            最終更新{' '}
            <time dateTime={updatedAt}>
              {formatCompactDateJst(withUtcOffsetFallback(updatedAt))}
            </time>
          </span>
        </div>
      </div>
    </header>
  );
};
