import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { creationSections } from '../creationSections';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel/styles';
import { creationLayout } from '@/components/blocks/CreationLayout';
import { SectionToc } from '@/components/blocks/SectionToc';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { RefObject } from 'react';
import type { ScenarioFormTexts } from './scenarioFormTexts';

type ScenarioCreationSidebarProps = {
  scrollViewportRef: RefObject<HTMLDivElement | null>;
  isBasicComplete: boolean;
  texts: Pick<ScenarioFormTexts, 'title' | 'guideLabel' | 'backLabel'>;
  backHref: Route;
};

const sections = Object.values(creationSections);

export const ScenarioCreationSidebar = ({
  scrollViewportRef,
  isBasicComplete,
  texts,
  backHref,
}: ScenarioCreationSidebarProps) => {
  return (
    <aside
      className={creationLayout.creationSidebar}
      aria-label={texts.guideLabel}
    >
      <Link href={backHref} className={browseCompactBackLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span className={underlineLabel}>{texts.backLabel}</span>
      </Link>
      <h1 id="scenario-form-title" className={creationLayout.creationTitle}>
        {texts.title}
      </h1>
      <div className={creationLayout.creationToc}>
        <SectionToc
          sections={sections}
          appearance="progress"
          scrollViewportRef={scrollViewportRef}
          details={{
            [creationSections.basic.id]: {
              note: '必須',
              isComplete: isBasicComplete,
            },
            [creationSections.overview.id]: { note: '任意' },
            [creationSections.play.id]: { note: '任意' },
            [creationSections.distribute.id]: { note: '任意' },
          }}
        />
      </div>
    </aside>
  );
};
