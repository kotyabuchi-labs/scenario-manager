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
  /** この項目の現在地とみなす、配下ではない画面 */
  relatedPath?: Route;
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
  href: '/settings',
  label: 'アプリ設定',
  icon: GearSix,
};

/** ログイン中のユーザーにはマイページとアプリ設定へのリンクを加える。 */
export const getSideMenuItems = (userName: string | undefined) => {
  if (isNil(userName)) {
    return { main: MAIN_NAV_ITEMS, bottom: [FEEDBACK_ITEM] };
  }

  const myPage: NavItem = {
    href: `/users/@${userName}`,
    label: 'マイページ',
    icon: User,
    relatedPath: '/profile',
  };

  return {
    main: [...MAIN_NAV_ITEMS, myPage],
    bottom: [FEEDBACK_ITEM, SETTINGS_ITEM],
  };
};

/** パスがその項目自身か配下のルート、または関連する画面なら現在地とみなす（`/scenarios-archive` は含めない）。 */
export const isNavItemActive = (
  { href, relatedPath }: NavItem,
  pathname: string,
) =>
  pathname === href ||
  pathname.startsWith(`${href}/`) ||
  pathname === relatedPath;

export type { NavItem };
