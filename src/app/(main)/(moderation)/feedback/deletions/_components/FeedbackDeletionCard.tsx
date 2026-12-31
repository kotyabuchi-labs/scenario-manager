import { isNil } from 'ramda';

import * as styles from './styles';

import { categoryMarker } from '@/app/(main)/feedback/_components/feedbackCategoryStyles';
import { getCategoryLabel } from '@/app/(main)/feedback/helpers';
import { Card } from '@/components/elements/card/card';
import { formatDateTimeJst } from '@/lib/formatters';

import type { FeedbackDeletion } from '../interface';

type FeedbackDeletionCardProps = {
  deletion: FeedbackDeletion;
};

const userLabel = (user: FeedbackDeletion['author']) =>
  isNil(user) ? '退会した利用者' : `${user.nickname}さん`;

/** 削除した投稿の元の内容と、削除の理由。 */
export const FeedbackDeletionCard = ({
  deletion,
}: FeedbackDeletionCardProps) => (
  <Card asChild>
    <article className={styles.card}>
      <span className={styles.card_category}>
        <span
          aria-hidden="true"
          className={categoryMarker({ category: deletion.category })}
        />
        {getCategoryLabel(deletion.category)}
      </span>
      <h2 className={styles.card_title}>{deletion.title}</h2>
      <p className={styles.card_description}>{deletion.description}</p>
      <p className={styles.card_meta}>
        {userLabel(deletion.author)}が{' '}
        <time dateTime={deletion.postedAt}>
          {formatDateTimeJst(deletion.postedAt)}
        </time>{' '}
        に投稿
      </p>
      <div className={styles.card_reason}>
        <h3 className={styles.card_reasonLabel}>削除の理由</h3>
        <p className={styles.card_reasonText}>{deletion.reason}</p>
        <p className={styles.card_meta}>
          {userLabel(deletion.moderator)}が{' '}
          <time dateTime={deletion.deletedAt}>
            {formatDateTimeJst(deletion.deletedAt)}
          </time>{' '}
          に削除
        </p>
      </div>
    </article>
  </Card>
);
