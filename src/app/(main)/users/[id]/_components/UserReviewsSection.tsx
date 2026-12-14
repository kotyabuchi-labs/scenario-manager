import { useId } from 'react';

import { userDetailSections } from '../sections';
import * as styles from './styles';

import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import { ReviewCard } from '@/components/blocks/ReviewCard';
import { Badge } from '@/components/elements/badge';

import type { UserViewModel } from '../viewModel';

type UserReviewsSectionProps = Pick<UserViewModel, 'reviews' | 'reviewCount'>;

/** ユーザーが書いたレビューを表示する。 */
export const UserReviewsSection = ({
  reviews,
  reviewCount,
}: UserReviewsSectionProps) => {
  const headingId = useId();
  const { id, label } = userDetailSections.reviews;

  return (
    <section id={id} aria-labelledby={headingId} className={styles.section}>
      <div className={styles.section_heading}>
        <h2 id={headingId} className={browseDetailSectionTitle}>
          {label}
        </h2>
        <Badge size="sm">{reviewCount}</Badge>
      </div>
      {reviews.length > 0 ? (
        <ul className={styles.reviews_list}>
          {reviews.map((review) => (
            <li key={review.userReviewId}>
              <ReviewCard
                header={{
                  kind: 'scenario',
                  scenario: review.scenario,
                  role: review.role,
                  createdAt: review.createdAt,
                }}
                review={review}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.section_empty}>まだレビューを書いていません。</p>
      )}
    </section>
  );
};
