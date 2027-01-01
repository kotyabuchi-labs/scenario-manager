import { ArrowSquareOut } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { policyNoteStyles } from '@/components/blocks/PolicyNote';

import type { DuplicatePost } from '@/app/(main)/feedback/adapter';

/** 直前の投稿とほぼ同じで送れなかったことを知らせる。入力中の内容を残すため、直前の投稿は新しいタブで開く。 */
export const DuplicatePostAlert = ({
  message,
  previousPost,
}: DuplicatePost) => (
  <span className={styles.duplicatePost}>
    {message}
    <Link
      href={`/feedback/${previousPost.feedbackId}`}
      target="_blank"
      rel="noopener"
      className={policyNoteStyles.note_link}
    >
      {previousPost.title} <ArrowSquareOut size={13} aria-hidden="true" />
      <span className={policyNoteStyles.note_newTab}>（新しいタブで開く）</span>
    </Link>
  </span>
);
