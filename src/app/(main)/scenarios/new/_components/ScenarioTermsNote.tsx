import Link from 'next/link';

import * as styles from './styles';

import { policyNoteStyles } from '@/components/blocks/PolicyNote';

type ScenarioTermsNoteProps = {
  /** 送信ボタンの説明として結び付けるときの id */
  id: string;
  /** 同意の文の書き出し（「登録すると、」など） */
  lead: string;
};

/** 保存の前に出す、利用規約への同意の案内。入力中の内容を残すため、規約は新しいタブで開く。 */
export const ScenarioTermsNote = ({ id, lead }: ScenarioTermsNoteProps) => (
  <p id={id} className={styles.termsNote}>
    {lead}
    <Link
      href="/terms"
      target="_blank"
      rel="noopener"
      className={policyNoteStyles.note_link}
    >
      利用規約
      <span className={policyNoteStyles.note_newTab}>（新しいタブで開く）</span>
    </Link>
    に同意したものとみなされます。
  </p>
);
