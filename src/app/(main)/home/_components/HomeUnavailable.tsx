import * as styles from '../styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

export const HomeUnavailable = () => (
  <>
    <h1 className={styles.srOnly}>ホーム</h1>
    <BrowsePanel layout="list" aria-labelledby="home-unavailable-title">
      <div className={styles.statusContent}>
        <h2 id="home-unavailable-title" className={styles.statusTitle}>
          ホームを表示できませんでした
        </h2>
        <p className={styles.statusDescription}>
          ページを再読み込みして、もう一度お試しください。
        </p>
      </div>
    </BrowsePanel>
  </>
);
