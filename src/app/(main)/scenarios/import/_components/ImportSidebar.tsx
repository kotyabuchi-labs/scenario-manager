import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { ImportSteps } from './ImportSteps';
import { importSites } from './importSites';
import * as styles from './styles';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel/styles';
import { creationLayout } from '@/components/blocks/CreationLayout';
import { underlineLabel } from '@/styles/interaction';

import type { ImportStepsProps } from './ImportSteps';

export const ImportSidebar = ({ step }: ImportStepsProps) => (
  <aside className={creationLayout.creationSidebar} aria-label="取り込みの案内">
    <Link href="/scenarios" className={browseCompactBackLink}>
      <ArrowLeft size={16} aria-hidden="true" />
      <span className={underlineLabel}>一覧に戻る</span>
    </Link>
    <h1 id="import-scenario-title" className={styles.importSidebar_title}>
      {/* 語の途中で折り返さないよう、区切りの位置を示す */}
      配布ページから
      <wbr />
      読み込む
    </h1>
    <ImportSteps step={step} />
    <section
      className={creationLayout.creationHint}
      aria-labelledby="import-sites-title"
    >
      <h2 id="import-sites-title" className={creationLayout.creationHintTitle}>
        読み込めるサイト
      </h2>
      <ul className={styles.importSidebar_sites}>
        {Object.values(importSites).map(({ name, mark, description }) => (
          <li key={name} className={styles.importSidebar_site}>
            <span
              aria-hidden="true"
              className={styles.importSite_mark}
              data-site={name}
            >
              {mark}
            </span>
            <span className={styles.importSidebar_siteDetails}>
              <strong className={styles.importSite_name}>{name}</strong>
              <span>{description}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className={creationLayout.creationHintDescription}>
        ゲームシステムとハンドアウト形式は配布ページから判別できないため、読み込んだあとに自分で選びます。
      </p>
    </section>
  </aside>
);
