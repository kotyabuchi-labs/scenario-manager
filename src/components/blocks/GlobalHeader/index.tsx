'use client';

import { BookOpen, Plus, SignIn } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { NotificationBellLink } from '@/components/blocks/NotificationBell';
import { ScenarioRegisterDialog } from '@/components/blocks/ScenarioRegisterDialog';
import { ToneToggle } from '@/components/blocks/ToneToggle';
import { ViewerUnavailable } from '@/components/blocks/ViewerUnavailable';
import { Avatar } from '@/components/elements/avatar';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { useAuth } from '@/context';
import { useDiscordAuth } from '@/hooks/useDiscordAuth';

import type { Route } from 'next';
import type { MouseEvent } from 'react';

type NavItem = {
  href: Route<string>;
  label: string;
};

const navItems: NavItem[] = [
  { href: '/home', label: 'ホーム' },
  { href: '/scenarios', label: 'シナリオ' },
  { href: '/sessions', label: 'セッション' },
];

/**
 * GlobalHeader - モバイル・タブレット（lg未満）のヘッダー
 *
 * ロゴ・（md以上で）主要ナビ・ログイン/プロフィール導線を持つ。
 * PC（lg以上）では非表示にし、SideMenu と DesktopHeader が同じ役割を担う（二重表示しない）。
 */
export const GlobalHeader = () => {
  const pathname = usePathname();
  const { user, discordMeta, isLoading, isAuthenticated, isUnavailable } =
    useAuth();
  const { login } = useDiscordAuth();
  const openAuthPrompt = useAuthPrompt();

  const isLoggedIn = !isLoading && isAuthenticated;

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isAuthenticated) return;
    event.preventDefault();
    openAuthPrompt({
      message: 'ホームを見るにはログインが必要です。',
      returnTo: '/home',
    });
  };

  const showScenarioRegisterButton =
    pathname.startsWith('/scenarios') &&
    pathname !== '/scenarios/new' &&
    pathname !== '/scenarios/import';
  const showSessionCreateButton =
    pathname.startsWith('/sessions') && pathname !== '/sessions/new';

  const handleClickLogin = () => {
    login();
  };

  const userAvatarUrl = user?.avatar ?? discordMeta?.avatarUrl;
  // マイページ（本人の公開プロフィール）。スマホでは下のナビに置かず、ヘッダーのアバターから開く
  const myPageHref = isNil(user)
    ? undefined
    : (`/users/${encodeURIComponent(user.userId)}` as const);

  return (
    <header className={styles.header}>
      {/* ロゴ */}
      <Link href="/home" className={styles.logo} onClick={handleHomeClick}>
        <div className={styles.logoIconFrame}>
          <BookOpen size={18} weight="fill" className={styles.logoIcon} />
        </div>
        <span className={styles.logoText}>シナプレ管理くん</span>
      </Link>

      {/* ナビゲーション */}
      <nav className={styles.navLinks}>
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={styles.navLink({ active })}
              {...(item.href === '/home' ? { onClick: handleHomeClick } : {})}
            >
              <span className={styles.navLinkText({ active })}>
                {item.label}
              </span>
              <span className={styles.navLinkLine({ active })} />
            </Link>
          );
        })}
      </nav>

      {/* ユーザー操作 */}
      <div className={styles.userArea}>
        {/* 知らせと再試行を収める幅を空けるため、確認できないときは配色の切り替えを出さない */}
        {isUnavailable ? null : <ToneToggle />}
        {isLoggedIn ? (
          <>
            {showScenarioRegisterButton && (
              <ScenarioRegisterDialog>
                <Button
                  type="button"
                  className={styles.registerButton}
                  prefix={<Plus aria-hidden />}
                >
                  シナリオを登録
                </Button>
              </ScenarioRegisterDialog>
            )}
            {showSessionCreateButton && (
              <LinkButton
                href="/sessions/new"
                className={styles.registerButton}
              >
                <Plus aria-hidden />
                セッションを作成
              </LinkButton>
            )}
            <NotificationBellLink />
            {isNil(myPageHref) ? null : (
              <Link
                href={myPageHref}
                className={styles.avatarTrigger}
                aria-label="マイページ"
                aria-current={isActive(myPageHref) ? 'page' : undefined}
              >
                <Avatar
                  {...(userAvatarUrl ? { src: userAvatarUrl } : {})}
                  alt="ユーザーアバター"
                  size="lg"
                  aria-hidden
                />
              </Link>
            )}
          </>
        ) : isUnavailable ? (
          <ViewerUnavailable />
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            status="secondary"
            prefix={<SignIn aria-hidden />}
            onClick={handleClickLogin}
          >
            ログイン
          </Button>
        )}
      </div>
    </header>
  );
};
