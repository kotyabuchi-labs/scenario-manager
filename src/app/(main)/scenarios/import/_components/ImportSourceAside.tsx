import { useId } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react/ssr';

import { importSites } from './importSites';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';

import type { ParsedScenario } from '@/lib/scenario-fetcher/types';

type ImportSourceAsideProps = {
  parsed: ParsedScenario;
};

export const ImportSourceAside = ({ parsed }: ImportSourceAsideProps) => {
  const headingId = useId();
  const site = importSites[parsed.sourceType];

  return (
    <aside
      className={creationLayout.creationPreview}
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className={creationLayout.creationPreviewTitle}>
        読み込んだページ
      </h2>
      <div className={styles.sourceAside_card}>
        <div className={styles.sourceAside_site}>
          <span
            aria-hidden="true"
            className={styles.importSite_mark}
            data-site={site.name}
          >
            {site.mark}
          </span>
          <span className={styles.importSite_name}>{site.name}</span>
        </div>
        <p className={styles.sourceAside_title}>
          {parsed.title?.value ?? '題名を読み込めませんでした'}
        </p>
        <p className={styles.sourceAside_url}>{parsed.sourceUrl}</p>
        <Button asChild size="sm" variant="outline" status="secondary">
          <a href={parsed.sourceUrl} target="_blank" rel="noopener noreferrer">
            配布ページを開く
            <ArrowSquareOut size={16} aria-hidden="true" />
            <span className={styles.sourceAside_newTabLabel}>
              （新しいタブで開きます）
            </span>
          </a>
        </Button>
      </div>
      <p className={creationLayout.creationPreviewNote}>
        配布URLとして、このページのURLも一緒に登録します。
      </p>
    </aside>
  );
};
