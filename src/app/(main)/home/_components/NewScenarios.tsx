import { useId } from 'react';
import { BookOpen, CaretRight } from '@phosphor-icons/react/ssr';

import * as styles from '../styles';

import { ScenarioCard } from '@/app/(main)/scenarios/_components/ScenarioCard';
import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { LinkButton } from '@/components/elements/link-button';

import type { NewScenariosProps } from '../interface';

export const NewScenarios = ({ scenarios }: NewScenariosProps) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.mainSection}>
      <BrowsePanelHeader
        id={headingId}
        title="新着おすすめシナリオ"
        actions={
          <LinkButton
            href="/scenarios"
            variant="ghost"
            status="secondary"
            size="sm"
          >
            シナリオを探す
            <CaretRight size={16} aria-hidden="true" />
          </LinkButton>
        }
      />

      {!scenarios ? (
        <SectionLoadError subject="新着おすすめシナリオ" />
      ) : scenarios.length === 0 ? (
        <div className={styles.emptyState}>
          <BookOpen className={styles.emptyStateIcon} aria-hidden="true" />
          <p className={styles.emptyStateText}>新着シナリオはまだありません</p>
        </div>
      ) : (
        <div className={styles.scenarioGrid}>
          {scenarios.map((scenario) => (
            <ScenarioCard
              key={scenario.scenarioId}
              scenario={scenario}
              titleLevel="h3"
            />
          ))}
        </div>
      )}
    </section>
  );
};
