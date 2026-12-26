'use client';

import { useState } from 'react';

import * as styles from '../styles';
import { FollowPeopleDialog } from './FollowPeopleDialog';
import { FOLLOW_LABELS, type FollowKind } from './kinds';

import type { UserFollow } from '../../viewModel';

type FollowPeopleProps = Pick<Extract<UserFollow, { type: 'own' }>, 'people'>;

const KINDS = ['following', 'followers'] as const satisfies FollowKind[];

/** 自分のページに出す、フォロー中とフォロワーの人数。押すと一覧を開く。 */
export const FollowPeople = ({ people }: FollowPeopleProps) => {
  // 閉じる動きの間も中身を出すため、閉じても kind は残す
  const [kind, setKind] = useState<FollowKind>('following');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className={styles.follow_counts}>
        {KINDS.map((item) => (
          <button
            key={item}
            type="button"
            className={styles.follow_count}
            onClick={() => {
              setKind(item);
              setIsOpen(true);
            }}
            aria-haspopup="dialog"
          >
            <span className={styles.follow_countValue}>
              {people?.[item].length ?? '—'}
            </span>
            <span className={styles.follow_countLabel}>
              {FOLLOW_LABELS[item].title}
            </span>
          </button>
        ))}
      </div>
      <FollowPeopleDialog
        kind={kind}
        people={people?.[kind] ?? null}
        open={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
};

export type { FollowPeopleProps };
