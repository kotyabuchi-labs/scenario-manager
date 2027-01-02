'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DotsThree, X } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import { useAuthPrompt } from '../AuthPrompt';
import { FeedbackModal } from '../FeedbackModal';
import { useScenarioQuickSearchDialog } from '../ScenarioQuickSearch';
import { isNavItemActive, MAIN_NAV_ITEMS } from '../SideMenu/navItems';
import { SpeedDialPanel } from '../SpeedDialFAB/SpeedDialPanel';
import {
  SHARE_FAILED_MESSAGE,
  SHARE_OPERATION,
  shareCurrentPage,
} from '../SpeedDialFAB/share';
import { useSpeedDial } from '../SpeedDialFAB/useSpeedDial';
import * as styles from './styles';

import { useAuth } from '@/context';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { CSSProperties, MouseEvent } from 'react';
import type { NavItem } from '../SideMenu/navItems';

const SCROLL_THRESHOLD = 10;

/** タブと丸いボタンのアイコンの大きさ（px） */
const ICON_SIZE = 22;

export const BottomNav = () => {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const lastScrollY = useRef(0);
  const { isOpen, close, toggle } = useSpeedDial();
  // クイック操作を開いている間は縮めない
  const isCollapsed = collapsed && !isOpen;
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const { addMessage, clearOperation } = useSystemMessageActions();
  const { isAuthenticated: isAuthenticatedNow } = useAuth();
  const openAuthPrompt = useAuthPrompt();
  const openQuickSearch = useScenarioQuickSearchDialog();
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const shouldRestoreFocusRef = useRef(true);

  useEffect(() => {
    const shouldFocusMenu = isOpen;
    const shouldFocusToggle =
      !isOpen && wasOpenRef.current && shouldRestoreFocusRef.current;
    const focusTimer = window.setTimeout(() => {
      if (shouldFocusMenu) menuRef.current?.querySelector('button')?.focus();
      else if (shouldFocusToggle) toggleRef.current?.focus();
    }, 50);
    wasOpenRef.current = isOpen;
    if (!isOpen) shouldRestoreFocusRef.current = true;
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  const handleActionClose = () => {
    shouldRestoreFocusRef.current = false;
    close();
  };

  // 続けて開くダイアログや離れる前の確認を閉じたときに戻れるよう、閉じて隠れる項目からフォーカスを移しておく
  const handleLeave = () => {
    toggleRef.current?.focus();
    handleActionClose();
  };

  const handleScenarioSearch = () => {
    handleActionClose();
    openQuickSearch(toggleRef);
  };

  const handleFeedbackOpen = () => {
    handleLeave();
    setIsFeedbackOpen(true);
  };

  const handleFeedbackOpenChange = (details: { open: boolean }) => {
    setIsFeedbackOpen(details.open);
  };

  const handleShare = useCallback(async () => {
    shouldRestoreFocusRef.current = false;
    close();
    clearOperation(SHARE_OPERATION);
    try {
      const result = await shareCurrentPage();
      if (result === 'clipboard') {
        addMessage('success', 'リンクをコピーしました', SHARE_OPERATION);
      }
    } catch {
      addMessage('danger', SHARE_FAILED_MESSAGE, SHARE_OPERATION);
    }
  }, [close, addMessage, clearOperation]);

  const handleScroll = useCallback(() => {
    const currentY = window.scrollY;
    const delta = currentY - lastScrollY.current;

    if (delta > SCROLL_THRESHOLD && !isOpen) {
      // 下へスクロール（コンテンツを読み進め）→ 選んでいるタブだけに縮める
      setCollapsed(true);
    } else if (delta < -SCROLL_THRESHOLD || currentY <= 0) {
      // 上へスクロール（戻る）か、いちばん上 → 元の形に戻す
      setCollapsed(false);
    }

    lastScrollY.current = currentY;
  }, [isOpen]);

  useEffect(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isAuthenticatedNow) return;
    event.preventDefault();
    openAuthPrompt({
      message: 'ホームを見るにはログインが必要です。',
      returnTo: '/home',
    });
  };

  const activeIndex = MAIN_NAV_ITEMS.findIndex((item) =>
    isNavItemActive(item, pathname),
  );
  const activeItem = MAIN_NAV_ITEMS[activeIndex];

  const renderTab = (item: NavItem) => {
    const { href, label, icon: Icon } = item;
    const active = isNavItemActive(item, pathname);
    // 縮んだ形では選んでいないタブを消し、選んでいるタブは押すと元の形に戻すボタンとして働く
    const hidden = isCollapsed && !active;
    const expands = isCollapsed && active;

    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (expands) {
        event.preventDefault();
        setCollapsed(false);
        return;
      }
      if (href === '/home') handleHomeClick(event);
    };

    return (
      <Link
        key={href}
        href={href}
        className={styles.navTab({ active, collapsed: isCollapsed })}
        aria-current={active ? 'page' : undefined}
        aria-label={expands ? `${label}（メニューを広げる）` : label}
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : undefined}
        onClick={handleClick}
      >
        <span className={styles.tabIcon({ active, collapsed: isCollapsed })}>
          <Icon
            size={ICON_SIZE}
            weight={active ? 'bold' : 'regular'}
            aria-hidden="true"
          />
        </span>
        {/* 名前は aria-label で持つので、読み上げからは隠す */}
        <span
          className={styles.tabLabel({ active, collapsed: isCollapsed })}
          aria-hidden="true"
        >
          {label}
        </span>
      </Link>
    );
  };

  return (
    <>
      <button
        type="button"
        className={styles.speedDial_overlay({ visible: isOpen })}
        onClick={close}
        aria-hidden="true"
        tabIndex={-1}
      />
      <div
        className={styles.navWrapper}
        data-bottom-nav-collapsed={isCollapsed}
      >
        {/* 通常の形と縮んだ形は同じカプセルのまま、幅・透明度・位置を動かして切り替える */}
        <nav
          className={styles.nav({
            collapsed: isCollapsed,
            empty: isCollapsed && isNil(activeItem),
          })}
          // biome-ignore lint/plugin: 選んでいるタブの幅と白いカプセルの位置は、名前の文字数と何番目かで決まるため CSS 変数で渡す。
          style={
            isNil(activeItem)
              ? undefined
              : ({
                  '--bottom-nav-active-index': activeIndex,
                  '--bottom-nav-label-chars': activeItem.label.length,
                } as CSSProperties)
          }
          aria-label="モバイルナビゲーション"
        >
          {isNil(activeItem) ? null : (
            <span
              className={styles.indicator({ collapsed: isCollapsed })}
              aria-hidden="true"
            />
          )}
          {MAIN_NAV_ITEMS.map(renderTab)}
        </nav>

        {/* クイック操作の丸いボタン。カプセルから離して右に置く */}
        <div className={styles.quickActions}>
          <section
            id="mobile-quick-actions"
            ref={menuRef}
            className={styles.speedDial_menu({ visible: isOpen })}
            aria-label="クイック操作"
            aria-hidden={!isOpen}
            inert={!isOpen}
          >
            <SpeedDialPanel
              isAuthenticated={isAuthenticatedNow}
              onClose={handleLeave}
              onFeedbackOpen={handleFeedbackOpen}
              onShare={handleShare}
              onScenarioSearch={handleScenarioSearch}
            />
          </section>
          <button
            type="button"
            ref={toggleRef}
            className={styles.fab({ open: isOpen, collapsed: isCollapsed })}
            onClick={toggle}
            aria-label={isOpen ? 'メニューを閉じる' : 'メニューを開く'}
            aria-expanded={isOpen}
            aria-controls="mobile-quick-actions"
          >
            {isOpen ? (
              <X size={ICON_SIZE} weight="bold" aria-hidden="true" />
            ) : (
              <DotsThree size={ICON_SIZE} weight="bold" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      <FeedbackModal
        open={isFeedbackOpen}
        onOpenChange={handleFeedbackOpenChange}
      />
    </>
  );
};
