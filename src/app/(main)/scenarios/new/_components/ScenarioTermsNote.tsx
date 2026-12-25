import Link from 'next/link';

import * as styles from './styles';

import { policyNoteStyles } from '@/components/blocks/PolicyNote';

type ScenarioTermsNoteProps = {
  /** 登録ボタンの説明として結び付けるときの id */
  id: string;
};

/** 登録の前に出す、利用規約への同意と、使ってよい画像の案内。入力中の内容を残すため、規約は新しいタブで開く。 */
export const ScenarioTermsNote = ({ id }: ScenarioTermsNoteProps) => (
  <p id={id} className={styles.termsNote}>
    登録すると、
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
    <br />
    画像は、ご自身で作成したもの、または権利者がWebサイトへの掲載を許可しているものを利用してください。
  </p>
);
