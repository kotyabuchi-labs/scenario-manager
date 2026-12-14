'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DotsThree, X } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import { useAuthPrompt } from '../AuthPrompt';
import { FeedbackModal } from '../FeedbackModal';
import { ScenarioRegisterDialog } from '../ScenarioRegisterDialog';
import { isNavItemActive, MAIN_NAV_ITEMS } from '../SideMenu/navItems';
import { SpeedDialPanel } from '../SpeedDialFAB/SpeedDialPanel';
import { shareCurrentPage } from '../SpeedDialFAB/share';
import { useSpeedDial } from '../SpeedDialFAB/useSpeedDial';
import * as styles from './styles';

import { useAuth } from '@/context';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { CSSProperties, MouseEvent } from 'react';
import type { NavItem } from '../SideMenu/navItems';

const SCROLL_THRESHOLD = 10;

const INDICATOR_POSITIONS = [0, 1, 2, 3] as const;

export const BottomNav = () => {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const lastScrollY = useRef(0);
  const { isOpen, close, toggle } = useSpeedDial();
  // クイック操作を開いている間は縮めない
  const isCollapsed = collapsed && !isOpen;
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isScenarioRegisterOpen, setIsScenarioRegisterOpen] = useState(false);
  const { addMessage } = useSystemMessageActions();
  const { isAuthenticated: isAuthenticatedNow } = useAuth();
  const openAuthPrompt = useAuthPrompt();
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

  const handleFeedbackOpen = () => {
    handleActionClose();
    setIsFeedbackOpen(true);
  };

  const handleFeedbackOpenChange = (details: { open: boolean }) => {
    setIsFeedbackOpen(details.open);
  };

  const handleScenarioRegister = () => {
    handleActionClose();
    setIsScenarioRegisterOpen(true);
  };

  const handleScenarioRegisterOpenChange = (details: { open: boolean }) => {
    setIsScenarioRegisterOpen(details.open);
  };

  const handleShare = useCallback(async () => {
    shouldRestoreFocusRef.current = false;
    close();
    try {
      const result = await shareCurrentPage();
      if (result === 'clipboard') {
        addMessage('success', 'リンクをコピーしました');
      }
    } catch {
      addMessage('danger', 'シェアに失敗しました');
    }
  }, [close, addMessage]);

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
    isNavItemActive(item.href, pathname),
  );
  const indicatorPosition = INDICATOR_POSITIONS[activeIndex];

  const renderTab = ({ href, label, icon: Icon }: NavItem) => {
    const active = isNavItemActive(href, pathname);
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
        // biome-ignore lint/plugin: 縮んだ形のタブの幅は名前の文字数で決まるため、文字数を CSS 変数で渡す。
        style={
          {
            '--bottom-nav-label-chars': label.length,
          } as CSSProperties
        }
        aria-current={active ? 'page' : undefined}
        aria-label={expands ? `${label}（メニューを広げる）` : label}
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : undefined}
        onClick={handleClick}
      >
        <span className={styles.tabIcon({ active, collapsed: isCollapsed })}>
          <Icon
            size={24}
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
            empty: isCollapsed && isNil(indicatorPosition),
          })}
          aria-label="モバイルナビゲーション"
        >
          {isNil(indicatorPosition) ? null : (
            <span
              className={styles.indicator({
                position: indicatorPosition,
                collapsed: isCollapsed,
              })}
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
              onClose={handleActionClose}
              onFeedbackOpen={handleFeedbackOpen}
              onScenarioRegister={handleScenarioRegister}
              onShare={handleShare}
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
              <X size={24} weight="bold" aria-hidden="true" />
            ) : (
              <DotsThree size={24} weight="bold" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      <FeedbackModal
        open={isFeedbackOpen}
        onOpenChange={handleFeedbackOpenChange}
      />
      <ScenarioRegisterDialog
        open={isScenarioRegisterOpen}
        onOpenChange={handleScenarioRegisterOpenChange}
      />
    </>
  );
};
