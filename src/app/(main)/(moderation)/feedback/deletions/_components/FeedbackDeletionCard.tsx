import { isNil } from 'ramda';

import * as styles from './styles';

import { categoryMarker } from '@/app/(main)/feedback/_components/feedbackCategoryStyles';
import { getCategoryLabel } from '@/app/(main)/feedback/helpers';
import { Card } from '@/components/elements/card/card';
import { formatCompactDateTimeJst } from '@/lib/formatters';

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
      <div className={styles.card_head}>
        <span className={styles.card_category}>
          <span
            aria-hidden="true"
            className={categoryMarker({ category: deletion.category })}
          />
          {getCategoryLabel(deletion.category)}
        </span>
        <p className={styles.card_meta}>
          <time dateTime={deletion.deletedAt}>
            {formatCompactDateTimeJst(deletion.deletedAt)}
          </time>{' '}
          に削除
        </p>
      </div>
      <h2 className={styles.card_title}>{deletion.title}</h2>
      <div className={styles.card_reason}>
        <div className={styles.card_head}>
          <h3 className={styles.card_reasonLabel}>削除の理由</h3>
          <p className={styles.card_moderator}>
            <span className={styles.card_moderatorName}>
              {userLabel(deletion.moderator)}
            </span>
            <span className={styles.card_moderatorAction}>が削除</span>
          </p>
        </div>
        <p className={styles.card_reasonText}>{deletion.reason}</p>
      </div>
      <p className={styles.card_description}>{deletion.description}</p>
      <p className={styles.card_meta}>
        {userLabel(deletion.author)} ・{' '}
        <time dateTime={deletion.postedAt}>
          {formatCompactDateTimeJst(deletion.postedAt)}
        </time>{' '}
        に投稿
      </p>
    </article>
  </Card>
);
