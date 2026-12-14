'use client';

import { useId } from 'react';
import { useFormContext } from 'react-hook-form';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/ssr';

import { ScenarioSearchModal } from './ScenarioSearchModal';
import { ScenarioSelectedCard } from './ScenarioSelectedCard';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';
import { useToggleState } from '@/hooks/use-toggle-state';

import type { ScenarioSummary, SystemSummary } from '../../interface';
import type { SessionFormInput } from '../../schema';
import type { ParticipantType } from '../ParticipantsSection/MemberListItem';

type ScenarioSelectSectionProps = {
  id?: string;
  systems: SystemSummary[];
  selectedScenario: ScenarioSummary | null;
  onSelect: (scenario: ScenarioSummary | null) => void;
  invitedMembers: Array<{
    userId: string;
    participantType: ParticipantType;
  }>;
};

export const ScenarioSelectSection = ({
  id,
  systems,
  selectedScenario,
  onSelect,
  invitedMembers,
}: ScenarioSelectSectionProps) => {
  const headingId = useId();
  const { register } = useFormContext<SessionFormInput>();
  const [isSearchModalOpen, toggleSearchModalOpen, , setSearchModalClosed] =
    useToggleState(false);

  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <div className={styles.scenarioSectionHeader}>
        <h2 id={headingId} className={creationLayout.creationSectionHeading}>
          シナリオ
        </h2>
        <p className={styles.scenarioSectionNote}>未定でも作成できます</p>
      </div>
      <input type="hidden" {...register('scenarioId')} />
      {selectedScenario ? (
        <ScenarioSelectedCard
          scenario={selectedScenario}
          onClear={() => onSelect(null)}
          onChange={toggleSearchModalOpen}
        />
      ) : (
        <div className={styles.scenarioSectionEmpty}>
          <Button
            type="button"
            variant="subtle"
            status="secondary"
            size="sm"
            onClick={toggleSearchModalOpen}
            prefix={<MagnifyingGlassIcon aria-hidden="true" />}
          >
            シナリオを検索
          </Button>
        </div>
      )}
      <ScenarioSearchModal
        open={isSearchModalOpen}
        onOpenChange={(details) => {
          if (!details.open) setSearchModalClosed();
        }}
        onSelect={onSelect}
        systems={systems}
        invitedMembers={invitedMembers}
      />
    </section>
  );
};
