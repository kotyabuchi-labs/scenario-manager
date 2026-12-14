import * as styles from '../styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { ReactNode } from 'react';

type HomePanelsProps = {
  sidebar: ReactNode;
  main: ReactNode;
  activity: ReactNode;
  loading?: boolean;
};

export const HomePanels = ({
  sidebar,
  main,
  activity,
  loading,
}: HomePanelsProps) => (
  <div className={styles.pageContainer}>
    <h1 className={styles.srOnly}>ホーム</h1>
    <div className={styles.pageGrid}>
      <BrowsePanel
        layout="filter"
        aria-labelledby={loading ? undefined : 'home-greeting'}
        aria-busy={loading}
      >
        <div className={styles.sidebarColumn}>{sidebar}</div>
      </BrowsePanel>
      <BrowsePanel layout="list" aria-busy={loading}>
        <div className={styles.mainContainer}>
          <div className={styles.mainGrid}>
            <div className={styles.mainColumn}>{main}</div>
            {activity}
          </div>
        </div>
      </BrowsePanel>
    </div>
  </div>
);
