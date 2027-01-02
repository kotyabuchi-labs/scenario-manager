'use client';

import { Plus, SignIn } from '@phosphor-icons/react/ssr';
import { usePathname } from 'next/navigation';

import { FeedbackPostAction } from './FeedbackPostAction';
import * as styles from './styles';
import { UserMenu } from './UserMenu';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { NotificationBell } from '@/components/blocks/NotificationBell';
import { ViewerUnavailable } from '@/components/blocks/ViewerUnavailable';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { useAuth } from '@/context';

const SECTION_LABELS = new Map([
  ['home', 'ホーム'],
  ['scenarios', 'シナリオ'],
  ['sessions', 'セッション'],
  ['recruitments', '募集'],
  ['feedback', 'フィードバック'],
  ['users', 'ユーザー'],
  ['profile', 'プロフィール設定'],
  ['settings', 'アプリ設定'],
  ['about', 'サービスについて'],
  ['privacy', 'プライバシーポリシー'],
  ['terms', '利用規約'],
]);

/**
 * PC のアプリヘッダー。左に区分名、右に区分の主な操作・ユーザー操作を置く。
 */
export const DesktopHeader = () => {
  const pathname = usePathname();
  const { user, signupAccount, isLoading, isAuthenticated, isUnavailable } =
    useAuth();
  const openAuthPrompt = useAuthPrompt();

  const [section = '', page, ...subpages] = pathname.split('/').filter(Boolean);
  const title = SECTION_LABELS.get(section);
  const isLoggedIn = !isLoading && isAuthenticated;
  const isBrowsePage = subpages.length === 0;
  const showSessionCreateButton =
    section === 'sessions' &&
    page !== 'new' &&
    (isBrowsePage || (page === 'history' && subpages.length === 1));
  const showRecruitmentButton = section === 'recruitments' && isBrowsePage;
  const showScenarioRegisterButton =
    section === 'scenarios' && isBrowsePage && page !== 'new';
  const showFeedbackButton = section === 'feedback' && isBrowsePage;

  return (
    <header className={styles.header}>
      {title ? <p className={styles.title}>{title}</p> : null}
      <div className={styles.actions}>
        {isLoggedIn && (showSessionCreateButton || showRecruitmentButton) ? (
          <LinkButton href="/sessions/new" size="md" status="primary">
            <Plus size={16} aria-hidden="true" />
            {showRecruitmentButton ? 'セッションを募集' : 'セッションを作成'}
          </LinkButton>
        ) : null}
        {isLoggedIn && showScenarioRegisterButton ? (
          <LinkButton href="/scenarios/new" size="md" status="primary">
            <Plus size={16} aria-hidden="true" />
            シナリオを登録
          </LinkButton>
        ) : null}
        {isLoggedIn && showFeedbackButton ? (
          <FeedbackPostAction key={pathname} />
        ) : null}
        {isLoggedIn ? <NotificationBell /> : null}
        {isLoggedIn ? (
          <UserMenu
            displayName={
              user?.nickname ?? (signupAccount?.displayName || 'ゲスト')
            }
            avatarUrl={user?.avatar ?? signupAccount?.avatarUrl ?? null}
          />
        ) : isUnavailable ? (
          <ViewerUnavailable />
        ) : (
          <Button
            variant="solid"
            status="primary"
            prefix={<SignIn size={16} aria-hidden="true" />}
            onClick={() => openAuthPrompt({})}
          >
            ログイン
          </Button>
        )}
      </div>
    </header>
  );
};
