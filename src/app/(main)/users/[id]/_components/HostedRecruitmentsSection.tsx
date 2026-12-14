import { useId } from 'react';

import { userDetailSections } from '../sections';
import * as styles from './styles';

import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';
import { Badge } from '@/components/elements/badge';

import type { Route } from 'next';
import type { UserViewModel } from '../viewModel';

type HostedRecruitmentsSectionProps = Pick<UserViewModel, 'hostedRecruitments'>;

/** 主催中の公開募集を募集一覧と同じカードで表示する。 */
export const HostedRecruitmentsSection = ({
  hostedRecruitments,
}: HostedRecruitmentsSectionProps) => {
  const headingId = useId();
  const { id, label } = userDetailSections.recruitments;

  return (
    <section id={id} aria-labelledby={headingId} className={styles.section}>
      <div className={styles.section_heading}>
        <h2 id={headingId} className={browseDetailSectionTitle}>
          {label}
        </h2>
        <Badge size="sm">{hostedRecruitments.length}</Badge>
      </div>
      {hostedRecruitments.length > 0 ? (
        <div className={styles.recruitments_grid}>
          {hostedRecruitments.map((session) => (
            <RecruitmentSessionCard
              key={session.gameSessionId}
              session={session}
              href={`/recruitments/${session.gameSessionId}` as Route}
              heading="h3"
            />
          ))}
        </div>
      ) : (
        <p className={styles.section_empty}>主催中の募集はありません</p>
      )}
    </section>
  );
};
