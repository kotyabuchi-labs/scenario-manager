'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { getSideMenuItems, isNavItemActive } from './navItems';
import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { useAuth } from '@/context';
import { underlineLabel } from '@/styles/interaction';

import type { MouseEvent } from 'react';
import type { NavItem } from './navItems';

/**
 * SideMenu - PC（lg以上）のグローバルナビゲーション
 *
 * 普段はアイコンだけの細い列。ホバーまたはメニュー内へのフォーカスで、
 * メイン領域の上に重ねてラベル付きの幅へ広がる（列が占める幅は変わらない）。
 * ラベルは閉じている間も DOM に残し、各リンクのアクセシブル名を保つ。
 * モバイルでは表示せず、BottomNav / SpeedDialFAB が役割を担う。
 */
export const SideMenu = () => {
  const pathname = usePathname();
  const { user, isLoading, isAuthenticated } = useAuth();
  const openAuthPrompt = useAuthPrompt();

  const items = getSideMenuItems(
    !isLoading && isAuthenticated ? user?.userName : undefined,
  );
  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isAuthenticated) return;
    event.preventDefault();
    openAuthPrompt({
      message: 'ホームを見るにはログインが必要です。',
      returnTo: '/home',
    });
  };

  const renderNavLink = (item: NavItem) => {
    const active = isNavItemActive(item.href, pathname);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={`group ${styles.item({ active })}`}
        {...(item.href === '/home' ? { onClick: handleHomeClick } : {})}
      >
        <span className={styles.itemIcon({ active })}>
          <item.icon
            size={24}
            weight={active ? 'fill' : 'regular'}
            aria-hidden="true"
          />
        </span>
        <span className={`${styles.itemLabel} ${underlineLabel}`}>
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside className={styles.sideMenu} aria-label="メインナビゲーション">
      <div className={styles.panel}>
        <SelectionIndicator tone="muted" />
        <Link
          href="/home"
          className={`group ${styles.brand}`}
          onClick={handleHomeClick}
        >
          <span className={styles.brandTile}>
            <svg width="28" height="28" aria-hidden="true">
              <use href="/mascot.svg#mascot" />
            </svg>
          </span>
          <span className={`${styles.brandLabel} ${underlineLabel}`}>
            シナプレ管理くん
          </span>
        </Link>

        <nav className={styles.nav} aria-label="メインメニュー">
          {items.main.map(renderNavLink)}
        </nav>

        <div className={styles.bottom}>{items.bottom.map(renderNavLink)}</div>
      </div>
    </aside>
  );
};
