import { Chat } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { getCategoryLabel, getStatusLabel } from '../../helpers';
import { categoryMarker } from '../feedbackCategoryStyles';
import { feedbackStatusBadgeVariant } from '../feedbackStatusStyles';
import { VoteButton } from '../VoteButton';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { formatCompactDateJst } from '@/lib/formatters';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { FeedbackWithUser } from '../../interface';

type FeedbackCardProps<T extends string> = {
  feedback: FeedbackWithUser;
  viewerId: string | null;
  href: Route<T>;
};

export const FeedbackCard = <T extends string>({
  feedback,
  viewerId,
  href,
}: FeedbackCardProps<T>) => (
  <Card asChild interactive overflow="visible" padding="none" radius="md">
    <article className={styles.card_container} data-testid="feedback-card">
      <VoteButton
        feedbackId={feedback.feedbackId}
        status={feedback.status}
        initialHasVoted={feedback.hasVoted}
        initialVoteCount={feedback.voteCount}
      />
      <div className={styles.card_body}>
        <div className={styles.card_badges}>
          <Badge variant={feedbackStatusBadgeVariant[feedback.status]}>
            {getStatusLabel(feedback.status)}
          </Badge>
          <span className={styles.card_category}>
            <span
              aria-hidden="true"
              className={categoryMarker({ category: feedback.category })}
            />
            {getCategoryLabel(feedback.category)}
          </span>
          {viewerId === feedback.userId ? (
            <Badge size="xs" variant="subtle">
              あなたの投稿
            </Badge>
          ) : null}
        </div>
        <h2 className={styles.card_title}>
          <Link<T> href={href} prefetch={false} className={styles.card_link}>
            <span className={underlineLabel}>{feedback.title}</span>
          </Link>
        </h2>
        {feedback.description ? (
          <p className={styles.card_description}>{feedback.description}</p>
        ) : null}
        <div className={styles.card_metadata}>
          <span>{feedback.user.nickname}</span>
          <time dateTime={feedback.createdAt}>
            {formatCompactDateJst(withUtcOffsetFallback(feedback.createdAt))}
          </time>
          <span className={styles.card_comments}>
            <Chat size={15} aria-hidden="true" />
            <span className={styles.card_screenReaderOnly}>コメント</span>
            {feedback.commentCount}
            <span className={styles.card_screenReaderOnly}>件</span>
          </span>
        </div>
      </div>
    </article>
  </Card>
);
