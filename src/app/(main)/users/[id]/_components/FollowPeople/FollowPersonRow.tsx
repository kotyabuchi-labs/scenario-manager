'use client';

import { DotsThreeVertical, UserMinus } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from '../styles';

import { Avatar } from '@/components/elements/avatar';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Menu } from '@/components/elements/menu/menu';

import type { FollowPerson } from '../../follow/adapter';

type FollowPersonRowProps = {
  person: FollowPerson;
  /** フォロワーの一覧だけに、外す操作を出す */
  canRemove: boolean;
  onRemove: () => void;
};

/** フォロー中とフォロワーの一覧の1人 */
export const FollowPersonRow = ({
  person: { userId, userName, nickname, image },
  canRemove,
  onRemove,
}: FollowPersonRowProps) => (
  <li className={styles.follow_person}>
    <Avatar
      size="md-plus"
      tone="neutral"
      src={image ?? ''}
      initial={Array.from(nickname.trim())[0] ?? ''}
      alt=""
    />
    <span className={styles.follow_personText}>
      <Link href={`/users/${userId}`} className={styles.follow_personName}>
        {nickname}
      </Link>
      <span className={styles.follow_personHandle}>@{userName}</span>
    </span>
    {canRemove ? (
      <Menu.Root positioning={{ placement: 'bottom-end' }} size="sm">
        <Menu.Trigger asChild>
          <IconButton
            type="button"
            size="xs"
            variant="ghost"
            status="secondary"
            aria-label={`${nickname}さんの操作`}
          >
            <DotsThreeVertical size={18} weight="bold" />
          </IconButton>
        </Menu.Trigger>
        <Menu.Positioner>
          <Menu.Content>
            <Menu.Item
              value="remove"
              onClick={() => onRemove()}
              className={styles.follow_removeItem}
            >
              <UserMinus size={18} />
              <Menu.ItemText>フォロワーから外す</Menu.ItemText>
            </Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Menu.Root>
    ) : null}
  </li>
);

export type { FollowPersonRowProps };
