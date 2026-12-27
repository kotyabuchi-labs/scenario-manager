'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import { type MemberCandidate, MemberCandidateRow } from '../MemberPicker';
import * as styles from '../styles';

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
        <MemberCandidateRow
          key={user.user_id}
          user={user}
          status={status}
          isSelected={user.user_id === selectedUserId}
        >
          <input
            type="radio"
            name={groupName}
            value={user.user_id}
            checked={user.user_id === selectedUserId}
            disabled={!isNil(status)}
            onChange={() => onSelect(user.user_id)}
            className={styles.memberCandidate_input}
          />
        </MemberCandidateRow>
      ))}
    </div>
  );
};

export type { MemberCandidatesProps };
