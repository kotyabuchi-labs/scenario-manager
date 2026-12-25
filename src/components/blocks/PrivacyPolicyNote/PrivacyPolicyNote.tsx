import Link from 'next/link';

import * as styles from './styles';

/** 個人情報を受け取る前に出す、プライバシーポリシーへの案内。入力中の内容を残すため、新しいタブで開く。 */
export const PrivacyPolicyNote = () => (
  <p className={styles.note}>
    登録する情報の取り扱いは、
    <Link
      href="/privacy"
      target="_blank"
      rel="noopener"
      className={styles.note_link}
    >
      プライバシーポリシー
      <span className={styles.note_newTab}>（新しいタブで開く）</span>
    </Link>
    で確認できます。
  </p>
);
