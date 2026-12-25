'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from '../styles';

import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';

import type { UserSummary } from '../../../memberSearch/actions';

type MemberCandidate = {
  user: UserSummary;
  /** 選べない理由（参加中・申請中）。選べる人は null */
  status: string | null;
};

type MemberCandidatesProps = {
  candidates: MemberCandidate[];
  selectedUserId: string | null;
  onSelect: (userId: string) => void;
};

/** 検索で見つかった利用者から、1人を選ぶ一覧 */
export const MemberCandidates = ({
  candidates,
  selectedUserId,
  onSelect,
}: MemberCandidatesProps) => {
  const groupName = useId();

  return (
    <div
      role="radiogroup"
      aria-label="候補"
      className={styles.memberCandidates}
    >
      {candidates.map(({ user, status }) => (
        <label key={user.user_id} className={styles.memberCandidate}>
          <input
            type="radio"
            name={groupName}
            value={user.user_id}
            checked={user.user_id === selectedUserId}
            disabled={!isNil(status)}
            onChange={() => onSelect(user.user_id)}
            className={styles.memberCandidate_radio}
          />
          <Avatar
            {...(user.image ? { src: user.image } : {})}
            alt=""
            size="md"
            initial={Array.from(user.nickname)[0] ?? ''}
          />
          <span className={styles.memberCandidate_names}>
            <strong className={styles.memberCandidate_nickname}>
              {user.nickname}
            </strong>
            <span className={styles.memberCandidate_userName}>
              @{user.user_name}
            </span>
          </span>
          {isNil(status) ? null : (
            <Badge size="sm" variant="muted">
              {status}
            </Badge>
          )}
          {user.user_id === selectedUserId ? (
            <Check
              size={18}
              weight="bold"
              aria-hidden="true"
              className={styles.memberCandidate_check}
            />
          ) : null}
        </label>
      ))}
    </div>
  );
};

export type { MemberCandidate, MemberCandidatesProps };
