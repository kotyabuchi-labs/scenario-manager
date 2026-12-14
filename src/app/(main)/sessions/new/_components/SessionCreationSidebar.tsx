'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { creationSections } from '../creationSections';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel/styles';
import { creationLayout } from '@/components/blocks/CreationLayout';
import { SectionToc } from '@/components/blocks/SectionToc';
import { ParticipantTypes } from '@/db/enum';
import { underlineLabel } from '@/styles/interaction';

import type { RefObject } from 'react';
import type { SessionFormInput } from '../schema';

type SessionCreationSidebarProps = {
  scrollViewportRef: RefObject<HTMLDivElement | null>;
};

const sections = Object.values(creationSections);

export const SessionCreationSidebar = ({
  scrollViewportRef,
}: SessionCreationSidebarProps) => {
  const { control } = useFormContext<SessionFormInput>();
  const [name, description, scenarioId, participation] = useWatch({
    control,
    name: [
      'sessionName',
      'sessionDescription',
      'scenarioId',
      'creatorParticipantType',
    ],
  });
  const { label: participationLabel } =
    ParticipantTypes[participation ?? 'KEEPER'];

  return (
    <aside
      className={creationLayout.creationSidebar}
      aria-labelledby="create-session-title"
    >
      <Link href="/sessions" className={browseCompactBackLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span className={underlineLabel}>一覧に戻る</span>
      </Link>
      <h1 id="create-session-title" className={creationLayout.creationTitle}>
        セッションを作成
      </h1>
      <div className={creationLayout.creationToc}>
        <SectionToc
          sections={sections}
          appearance="progress"
          scrollViewportRef={scrollViewportRef}
          details={{
            [creationSections.basic.id]: {
              note: '必須',
              isComplete: Boolean(name?.trim() && description?.trim()),
            },
            [creationSections.scenario.id]: {
              note: '任意',
              isComplete: Boolean(scenarioId),
            },
            [creationSections.participants.id]: { note: '任意' },
            [creationSections.settings.id]: { note: '任意' },
          }}
        />
      </div>
      <section
        className={creationLayout.creationHint}
        aria-labelledby="creation-hint-title"
      >
        <h2
          id="creation-hint-title"
          className={creationLayout.creationHintTitle}
        >
          必須はセッション名と募集文だけ
        </h2>
        <p className={creationLayout.creationHintDescription}>
          シナリオ・日程・人数は未定のままでも作れます。日程は、参加者のスケジュールを集めてから確定できます。
        </p>
        <p className={creationLayout.creationHintDescription}>
          作成すると、あなたは{participationLabel}として参加します。
        </p>
      </section>
    </aside>
  );
};
