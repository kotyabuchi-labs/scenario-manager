import * as styles from '../styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SectionLoadError } from '@/components/blocks/SectionLoadError';

export const HomeUnavailable = () => (
  <>
    <h1 className={styles.srOnly}>ホーム</h1>
    <BrowsePanel layout="list" aria-labelledby="home-unavailable-title">
      <div className={styles.statusContent}>
        <h2 id="home-unavailable-title" className={styles.statusTitle}>
          ホームを表示できませんでした
        </h2>
        <SectionLoadError subject="利用者情報" align="start" />
      </div>
    </BrowsePanel>
  </>
);
