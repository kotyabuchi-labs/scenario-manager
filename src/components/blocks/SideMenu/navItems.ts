import {
  BookOpen,
  Calendar,
  ChatText,
  GearSix,
  House,
  Megaphone,
  User,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import type { Route } from 'next';

type NavItem = {
  href: Route<`/users/${string}`>;
  label: string;
  icon: typeof House;
};

/** 主要な4画面。PC のサイドメニューとスマホの下のナビで共有する。 */
export const MAIN_NAV_ITEMS: NavItem[] = [
  { href: '/home', label: 'ホーム', icon: House },
  { href: '/scenarios', label: 'シナリオ', icon: BookOpen },
  { href: '/sessions', label: 'セッション', icon: Calendar },
  { href: '/recruitments', label: '募集', icon: Megaphone },
];

const FEEDBACK_ITEM: NavItem = {
  href: '/feedback',
  label: 'フィードバック',
  icon: ChatText,
};

const SETTINGS_ITEM: NavItem = {
  href: '/profile',
  label: '設定',
  icon: GearSix,
};

/** ログイン中のユーザーには公開プロフィールと設定へのリンクを加える。 */
export const getSideMenuItems = (userId: string | undefined) => {
  if (isNil(userId)) {
    return { main: MAIN_NAV_ITEMS, bottom: [FEEDBACK_ITEM] };
  }

  const myPage: NavItem = {
    href: `/users/${encodeURIComponent(userId)}`,
    label: 'マイページ',
    icon: User,
  };

  return {
    main: [...MAIN_NAV_ITEMS, myPage],
    bottom: [FEEDBACK_ITEM, SETTINGS_ITEM],
  };
};

/** パスがその項目自身か配下のルートなら現在地とみなす（`/scenarios-archive` は含めない）。 */
export const isNavItemActive = (href: string, pathname: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export type { NavItem };
