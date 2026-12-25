import Link from 'next/link';

import * as styles from './styles';

type PolicyLinksProps = {
  /** リンクを押したとき（メニューを閉じるなど） */
  onNavigate?: () => void;
};

/** 利用規約とプライバシーポリシーへの控えめなリンク。クイック操作とプロフィール設定の末尾に置く。 */
export const PolicyLinks = ({ onNavigate }: PolicyLinksProps) => (
  <div className={styles.policyLinks}>
    <Link
      href="/terms"
      className={styles.policyLinks_link}
      onClick={() => onNavigate?.()}
    >
      利用規約
    </Link>
    <Link
      href="/privacy"
      className={styles.policyLinks_link}
      onClick={() => onNavigate?.()}
    >
      プライバシーポリシー
    </Link>
  </div>
);

export type { PolicyLinksProps };
