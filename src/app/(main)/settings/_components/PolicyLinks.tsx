import Link from 'next/link';

import * as styles from './styles';

/** 利用規約とプライバシーポリシーへの控えめなリンク。 */
export const PolicyLinks = () => (
  <div className={styles.policyLinks}>
    <Link href="/terms" className={styles.policyLinks_link}>
      利用規約
    </Link>
    <Link href="/privacy" className={styles.policyLinks_link}>
      プライバシーポリシー
    </Link>
  </div>
);
