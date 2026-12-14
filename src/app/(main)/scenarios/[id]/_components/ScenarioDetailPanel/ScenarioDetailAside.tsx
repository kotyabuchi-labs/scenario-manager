'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import { NextSessionCard } from './NextSessionCard';
import * as styles from './styles';

import { SectionToc } from '@/components/blocks/SectionToc';

import type { SessionWithKeeper } from '../../interface';
import type { getScenarioDetailSections } from '../../sections';

type ScenarioDetailAsideProps = {
  sections: ReturnType<typeof getScenarioDetailSections>;
  nextSession: SessionWithKeeper | null;
};

/** シナリオ詳細の本文に並ぶ目次と次回の開催。 */
export const ScenarioDetailAside = ({
  sections,
  nextSession,
}: ScenarioDetailAsideProps) => {
  const tocTitleId = useId();

  return (
    <div data-browse-panel-detail-aside className={styles.aside}>
      {sections.length > 0 ? (
        <div>
          <h2 id={tocTitleId} className={styles.aside_tocTitle}>
            目次
          </h2>
          <SectionToc
            sections={sections}
            appearance="rows"
            ariaLabelledBy={tocTitleId}
          />
        </div>
      ) : null}
      {isNil(nextSession) ? null : <NextSessionCard session={nextSession} />}
    </div>
  );
};
