'use client';

import { GearSix, SignOut, User } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar/avatar';
import { Menu } from '@/components/elements/menu/menu';
import { useLogout } from '@/hooks/useLogout';
import { canLeave } from '@/lib/leaveGuard';

type UserMenuProps = {
  displayName: string;
  avatarUrl: string | null;
};

/** ヘッダー右上のアバター。クリックで2つの設定とログアウトのメニューを開く。 */
export const UserMenu = ({ displayName, avatarUrl }: UserMenuProps) => {
  const { isPending, handleLogout } = useLogout();

  const handleSelect = ({ value }: { value: string }) => {
    if (value === 'logout' && canLeave(handleLogout)) handleLogout();
  };

  return (
    <Menu.Root
      positioning={{ placement: 'bottom-end' }}
      onSelect={handleSelect}
    >
      <Menu.Trigger
        className={styles.avatarTrigger}
        aria-label={`ユーザーメニュー: ${displayName}`}
      >
        <Avatar size="lg" {...(isNil(avatarUrl) ? {} : { src: avatarUrl })} />
      </Menu.Trigger>
      <Menu.Positioner>
        <Menu.Content>
          <Menu.ItemGroup>
            <Menu.ItemGroupLabel>{displayName}</Menu.ItemGroupLabel>
            <Menu.Item value="profile" asChild>
              <Link href="/profile">
                <User aria-hidden="true" />
                <Menu.ItemText>プロフィール設定</Menu.ItemText>
              </Link>
            </Menu.Item>
            <Menu.Item value="settings" asChild>
              <Link href="/settings">
                <GearSix aria-hidden="true" />
                <Menu.ItemText>アプリ設定</Menu.ItemText>
              </Link>
            </Menu.Item>
          </Menu.ItemGroup>
          <Menu.Separator />
          <Menu.Item value="logout" disabled={isPending}>
            <SignOut aria-hidden="true" />
            <Menu.ItemText>ログアウト</Menu.ItemText>
          </Menu.Item>
        </Menu.Content>
      </Menu.Positioner>
    </Menu.Root>
  );
};
