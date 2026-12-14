import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { creationSections } from '../creationSections';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel/styles';
import { creationLayout } from '@/components/blocks/CreationLayout';
import { SectionToc } from '@/components/blocks/SectionToc';
import { Button } from '@/components/elements/button/button';
import { underlineLabel } from '@/styles/interaction';

import type { RefObject } from 'react';

type ScenarioCreationSidebarProps = {
  scrollViewportRef: RefObject<HTMLDivElement | null>;
  isBasicComplete: boolean;
};

const sections = Object.values(creationSections);

export const ScenarioCreationSidebar = ({
  scrollViewportRef,
  isBasicComplete,
}: ScenarioCreationSidebarProps) => {
  return (
    <aside
      className={creationLayout.creationSidebar}
      aria-label="シナリオ登録の案内"
    >
      <Link href="/scenarios" className={browseCompactBackLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span className={underlineLabel}>一覧に戻る</span>
      </Link>
      <h1 id="create-scenario-title" className={creationLayout.creationTitle}>
        シナリオを登録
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
      <section
        className={creationLayout.creationHint}
        aria-labelledby="scenario-import-hint-title"
      >
        <h2
          id="scenario-import-hint-title"
          className={creationLayout.creationHintTitle}
        >
          配布ページから読み込む
        </h2>
        <p className={creationLayout.creationHintDescription}>
          BOOTH・TALTO のページなら、名前や人数を読み込めます。
        </p>
        <Button asChild size="md" variant="outline" status="secondary">
          <Link href="/scenarios/import">URLから読み込む</Link>
        </Button>
      </section>
    </aside>
  );
};
