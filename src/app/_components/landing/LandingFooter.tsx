import Link from 'next/link';

import * as styles from './styles';

export const LandingFooter = () => (
  <footer className={styles.footer_container}>
    <strong className={styles.footer_name}>シナプレ管理くん</strong>
    <nav aria-label="フッター" className={styles.footer_navigation}>
      <Link href="/about" className={styles.footer_link}>
        サービスについて
      </Link>
      <Link href="/about#sec-copyright" className={styles.footer_link}>
        権利表記
      </Link>
      <Link href="/terms" className={styles.footer_link}>
        利用規約
      </Link>
      <Link href="/privacy" className={styles.footer_link}>
        プライバシーポリシー
      </Link>
      <Link href="/feedback" className={styles.footer_link}>
        フィードバック
      </Link>
    </nav>
    <p className={styles.footer_note}>
      各シナリオ・システムの権利は、それぞれの権利者に帰属します
    </p>
  </footer>
);
