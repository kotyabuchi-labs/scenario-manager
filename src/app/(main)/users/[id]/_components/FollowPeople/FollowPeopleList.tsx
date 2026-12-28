'use client';

import { useTransition } from 'react';
import { Warning } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import * as styles from '../styles';
import { FollowPersonRow } from './FollowPersonRow';
import { FOLLOW_LABELS, type FollowKind } from './kinds';

import { RetryButton } from '@/components/elements/retry-button';

import type { FollowPerson } from '../../follow/adapter';

type FollowPeopleListProps = {
  kind: FollowKind;
  /** 読み込めなかったら null */
  people: FollowPerson[] | null;
  onRemove: (person: FollowPerson) => void;
};

/** ダイアログに並べる、フォロー中かフォロワーの人たち。いないときと読み込めなかったときの表示も持つ。 */
export const FollowPeopleList = ({
  kind,
  people,
  onRemove,
}: FollowPeopleListProps) => {
  const router = useRouter();
  const [isRetrying, startRetry] = useTransition();
  const { title, empty } = FOLLOW_LABELS[kind];

  if (isNil(people)) {
    return (
      <div role="alert" className={styles.follow_notice}>
        <Warning className={styles.follow_errorIcon} aria-hidden="true" />
        <p>{title}を読み込めませんでした</p>
        <RetryButton
          variant="subtle"
          status="secondary"
          loading={isRetrying}
          onClick={() => startRetry(() => router.refresh())}
        />
      </div>
    );
  }
  if (people.length === 0) {
    return <p className={styles.follow_notice}>{empty}</p>;
  }
  return (
    <ul className={styles.follow_list}>
      {people.map((person) => (
        <FollowPersonRow
          key={person.userId}
          person={person}
          canRemove={kind === 'followers'}
          onRemove={() => onRemove(person)}
        />
      ))}
    </ul>
  );
};

export type { FollowPeopleListProps };
