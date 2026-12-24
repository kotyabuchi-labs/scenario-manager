'use client';

import { Plus, SignIn } from '@phosphor-icons/react/ssr';
import { usePathname } from 'next/navigation';

import { FeedbackPostAction } from './FeedbackPostAction';
import * as styles from './styles';
import { UserMenu } from './UserMenu';

import { NotificationBell } from '@/components/blocks/NotificationBell';
import { ScenarioRegisterDialog } from '@/components/blocks/ScenarioRegisterDialog';
import { ToneToggle } from '@/components/blocks/ToneToggle';
import { ViewerUnavailable } from '@/components/blocks/ViewerUnavailable';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { useAuth } from '@/context';
import { useDiscordAuth } from '@/hooks/useDiscordAuth';

type DesktopHeaderProps = {
  /** ユーザーメニューの「ログアウト」で呼ぶ Server Action */
  onLogout: () => Promise<void>;
};

const SECTION_LABELS = new Map([
  ['home', 'ホーム'],
  ['scenarios', 'シナリオ'],
  ['sessions', 'セッション'],
  ['recruitments', '募集'],
  ['feedback', 'フィードバック'],
  ['users', 'ユーザー'],
  ['profile', '設定'],
  ['about', 'サービスについて'],
]);

/**
 * PC のアプリヘッダー。左に区分名、右に配色の切り替え・区分の主な操作・ユーザー操作を置く。
 */
export const DesktopHeader = ({ onLogout }: DesktopHeaderProps) => {
  const pathname = usePathname();
  const { user, discordMeta, isLoading, isAuthenticated, isUnavailable } =
    useAuth();
  const { login } = useDiscordAuth();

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
    section === 'scenarios' &&
    isBrowsePage &&
    page !== 'new' &&
    page !== 'import';
  const showFeedbackButton = section === 'feedback' && isBrowsePage;

  return (
    <header className={styles.header}>
      {title ? <p className={styles.title}>{title}</p> : null}
      <div className={styles.actions}>
        <ToneToggle />
        {isLoggedIn && (showSessionCreateButton || showRecruitmentButton) ? (
          <LinkButton href="/sessions/new" size="md" status="primary">
            <Plus size={16} aria-hidden="true" />
            {showRecruitmentButton ? 'セッションを募集' : 'セッションを作成'}
          </LinkButton>
        ) : null}
        {isLoggedIn && showScenarioRegisterButton ? (
          <ScenarioRegisterDialog>
            <Button type="button" size="md" status="primary">
              <Plus size={16} aria-hidden="true" />
              シナリオを登録
            </Button>
          </ScenarioRegisterDialog>
        ) : null}
        {isLoggedIn && showFeedbackButton ? (
          <FeedbackPostAction key={pathname} />
        ) : null}
        {isLoggedIn ? <NotificationBell /> : null}
        {isLoggedIn ? (
          <UserMenu
            displayName={user?.nickname ?? discordMeta?.displayName ?? 'ゲスト'}
            avatarUrl={user?.avatar ?? discordMeta?.avatarUrl ?? null}
            onLogout={onLogout}
          />
        ) : isUnavailable ? (
          <ViewerUnavailable />
        ) : (
          <Button
            variant="solid"
            status="primary"
            prefix={<SignIn size={16} aria-hidden="true" />}
            onClick={() => login()}
          >
            ログイン
          </Button>
        )}
      </div>
    </header>
  );
};
