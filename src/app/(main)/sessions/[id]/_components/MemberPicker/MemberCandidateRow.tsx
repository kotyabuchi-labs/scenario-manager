import { Check } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from '../styles';

import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';

import type { UserSummary } from '../../../memberSearch/actions';

type MemberCandidate = {
  user: UserSummary;
  /** 選べない理由（参加中・申請中など）。選べる人は null */
  status: string | null;
};

type MemberCandidateRowProps = MemberCandidate & {
  isSelected: boolean;
  /** 選ぶための input（1人なら radio、複数なら checkbox）。見た目は行が表すので隠す */
} & React.PropsWithChildren;

/** 利用者の候補の1行。行のどこを押しても選べる */
export const MemberCandidateRow = ({
  user,
  status,
  isSelected,
  children,
}: MemberCandidateRowProps) => (
  // biome-ignore lint/a11y/noLabelWithoutControl: input は呼ぶ側が children で渡す
  <label className={styles.memberCandidate}>
    {children}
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
      <span className={styles.memberCandidate_userName}>@{user.user_name}</span>
    </span>
    {isNil(status) ? null : (
      <Badge size="sm" variant="muted">
        {status}
      </Badge>
    )}
    {isSelected ? (
      <Check
        size={18}
        weight="bold"
        aria-hidden="true"
        className={styles.memberCandidate_check}
      />
    ) : null}
  </label>
);

export type { MemberCandidate, MemberCandidateRowProps };
