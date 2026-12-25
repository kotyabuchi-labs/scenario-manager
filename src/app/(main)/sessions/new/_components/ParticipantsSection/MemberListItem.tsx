'use client';

import { XIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Select, type SelectItem } from '@/components/elements/select';
import { ParticipantTypes } from '@/db/enum';

import type { Database } from '@/db/types';
import type { UserSummary } from '../../../memberSearch/actions';

type ParticipantType = Database['public']['Enums']['participant_type'];

const roles = [
  ParticipantTypes.PLAYER,
  ParticipantTypes.SPECTATOR,
  ParticipantTypes.KEEPER,
];

const roleItems: SelectItem[] = roles.map(({ value, label }) => ({
  label,
  value,
}));

type MemberListItemProps = {
  /** ユーザー情報 */
  user: UserSummary;
  /** 参加者タイプ */
  role: ParticipantType;
  /** 役割変更時のコールバック */
  onRoleChange: (role: ParticipantType) => void;
  /** 削除時のコールバック */
  onRemove: () => void;
};

export const MemberListItem = ({
  user,
  role,
  onRoleChange,
  onRemove,
}: MemberListItemProps) => {
  return (
    <li className={styles.memberItem}>
      <div className={styles.memberItem_info}>
        <Avatar
          {...(user.image ? { src: user.image } : {})}
          alt=""
          size="md"
          shape="square"
          initial={Array.from(user.nickname)[0] ?? ''}
        />
        <span
          className={styles.memberItem_nickname}
          title={`@${user.user_name}`}
        >
          {user.nickname}
        </span>
      </div>

      <div className={styles.memberItem_actions}>
        <Select
          items={roleItems}
          value={[role]}
          onValueChange={({ value }) => {
            const selected = roles.find((item) => item.value === value[0]);
            if (!isNil(selected)) onRoleChange(selected.value);
          }}
          aria-label={`${user.nickname}さんの参加種別`}
          variant="minimal"
          size="xs"
        />
        <IconButton
          type="button"
          aria-label={`${user.nickname}さんの招待を外す`}
          onClick={onRemove}
          variant="ghost"
          status="secondary"
          size="xs"
        >
          <XIcon aria-hidden="true" />
        </IconButton>
      </div>
    </li>
  );
};

export type { ParticipantType, MemberListItemProps };
