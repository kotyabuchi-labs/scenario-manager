import Link from 'next/link';

import { AuthAction } from './AuthAction';
import * as styles from './styles';

import { Mascot } from '@/components/elements/Mascot';

type LandingHeaderProps = {
  isAuthenticated: boolean;
};

export const LandingHeader = ({ isAuthenticated }: LandingHeaderProps) => (
  <header className={styles.header_frame}>
    <div className={styles.header_bar}>
      <Link href="/" className={styles.header_brand}>
        <span className={styles.header_logo} aria-hidden="true">
          <Mascot />
        </span>
        シナプレ管理くん
      </Link>
      <nav aria-label="サイト内" className={styles.header_navigation}>
        <Link href="/scenarios" className={styles.header_link}>
          シナリオを探す
        </Link>
        <Link href="/recruitments" className={styles.header_link}>
          募集を見る
        </Link>
        <Link href="#features" className={styles.header_link}>
          できること
        </Link>
        <Link href="/about" className={styles.header_link}>
          サービスについて
        </Link>
      </nav>
      <div className={styles.header_action}>
        <AuthAction
          isAuthenticated={isAuthenticated}
          label="ログイン"
          size="md"
        />
      </div>
    </div>
  </header>
);
