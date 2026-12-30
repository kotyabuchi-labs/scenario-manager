'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { creationSections } from '../creationSections';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel/styles';
import { creationLayout } from '@/components/blocks/CreationLayout';
import { SectionToc } from '@/components/blocks/SectionToc';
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
  const [name, description, scenarioId] = useWatch({
    control,
    name: ['sessionName', 'sessionDescription', 'scenarioId'],
  });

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
              isRequired: true,
              isComplete: Boolean(name?.trim() && description?.trim()),
            },
            [creationSections.scenario.id]: {
              isComplete: Boolean(scenarioId),
            },
          }}
        />
      </div>
    </aside>
  );
};
