'use client';

import { DotsThreeVertical, UserMinus } from '@phosphor-icons/react/ssr';

import * as styles from '../../styles';

import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Menu } from '@/components/elements/menu/menu';

type ParticipantMenuProps = {
  name: string;
  onRemove: () => void;
};

/** 参加者のカードに置く、主催者のためのメニュー */
export const ParticipantMenu = ({ name, onRemove }: ParticipantMenuProps) => (
  <Menu.Root positioning={{ placement: 'bottom-end' }} size="sm">
    <Menu.Trigger asChild>
      <IconButton
        type="button"
        size="xs"
        variant="ghost"
        status="secondary"
        aria-label={`${name}の操作`}
      >
        <DotsThreeVertical size={18} weight="bold" />
      </IconButton>
    </Menu.Trigger>
    <Menu.Positioner>
      <Menu.Content className={styles.sessionActions_menuContent}>
        <Menu.Item
          value="remove"
          onClick={() => onRemove()}
          className={styles.sessionActions_menuItem({ danger: true })}
        >
          <UserMinus size={18} />
          <Menu.ItemText>参加者から外す</Menu.ItemText>
        </Menu.Item>
      </Menu.Content>
    </Menu.Positioner>
  </Menu.Root>
);

export type { ParticipantMenuProps };
