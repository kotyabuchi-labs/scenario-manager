'use client';

import { type Ref, useId } from 'react';
import { isNil } from 'ramda';

import { type MemberCandidate, MemberCandidateRow } from '../MemberPicker';
import * as styles from '../styles';

import type { UserSummary } from '../../../memberSearch/actions';

type InviteCandidatesProps = {
  ref?: Ref<HTMLDivElement>;
  /** どこから並べた候補か（フォロー中・検索結果・選択中） */
  label: string;
  candidates: MemberCandidate[];
  selectedUserIds: string[];
  onToggle: (user: UserSummary) => void;
};

/** 招待する利用者を、何人でも選べる一覧 */
export const InviteCandidates = ({
  ref,
  label,
  candidates,
  selectedUserIds,
  onToggle,
}: InviteCandidatesProps) => {
  const labelId = useId();

  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset の枠と legend の配置を使わず、見出しと一覧の間隔をそろえる
    <div
      ref={ref}
      role="group"
      aria-labelledby={labelId}
      className={styles.memberCandidates}
    >
      <span id={labelId} className={styles.memberCandidates_label}>
        {label}
      </span>
      {candidates.map(({ user, status }) => {
        const isSelected = selectedUserIds.includes(user.user_id);
        return (
          <MemberCandidateRow
            key={user.user_id}
            user={user}
            status={status}
            isSelected={isSelected}
          >
            <input
              type="checkbox"
              checked={isSelected}
              disabled={!isNil(status)}
              onChange={() => onToggle(user)}
              className={styles.memberCandidate_input}
            />
          </MemberCandidateRow>
        );
      })}
    </div>
  );
};

export type { InviteCandidatesProps };
