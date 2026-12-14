'use client';

import { useTransition } from 'react';
import { SignOut, User } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar/avatar';
import { Menu } from '@/components/elements/menu/menu';

type UserMenuProps = {
  displayName: string;
  avatarUrl: string | null;
  onLogout: () => Promise<void>;
};

/** ヘッダー右上のアバター。クリックでプロフィール設定とログアウトのメニューを開く。 */
export const UserMenu = ({
  displayName,
  avatarUrl,
  onLogout,
}: UserMenuProps) => {
  const [isPending, startTransition] = useTransition();

  const handleSelect = ({ value }: { value: string }) => {
    if (value !== 'logout') return;
    startTransition(async () => {
      await onLogout();
    });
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
