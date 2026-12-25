import Link from 'next/link';

import * as styles from './styles';

type PolicyNoteProps = {
  /** 続けるボタンの説明として結び付けるときの id */
  id?: string;
};

/** ログインと利用登録の前に出す、利用規約への同意とプライバシーポリシーの案内。入力中の内容を残すため、新しいタブで開く。 */
export const PolicyNote = ({ id }: PolicyNoteProps) => (
  <p id={id} className={styles.note}>
    続けると、
    <Link
      href="/terms"
      target="_blank"
      rel="noopener"
      className={styles.note_link}
    >
      利用規約
      <span className={styles.note_newTab}>（新しいタブで開く）</span>
    </Link>
    に同意したものとみなされます。登録する情報の取扱いは、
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

export type { PolicyNoteProps };
