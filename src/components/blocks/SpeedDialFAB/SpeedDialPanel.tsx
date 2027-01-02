'use client';

import {
  BookOpenText,
  CalendarPlus,
  ChatText,
  Info,
  ListBullets,
  MagnifyingGlass,
  Megaphone,
  ShareNetwork,
  SignIn,
} from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';

import {
  QUICK_SEARCH_KEY_SHORTCUTS,
  ShortcutHint,
} from '../ScenarioQuickSearch';
import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { canLeave } from '@/lib/leaveGuard';

import type { Route } from 'next';

type SpeedDialPanelProps = {
  isAuthenticated: boolean;
  onClose: () => void;
  onFeedbackOpen: () => void;
  onShare: () => void;
  onScenarioSearch: () => void;
};

export const SpeedDialPanel = ({
  isAuthenticated,
  onClose,
  onFeedbackOpen,
  onShare,
  onScenarioSearch,
}: SpeedDialPanelProps) => {
  const router = useRouter();
  const openAuthPrompt = useAuthPrompt();
  const { isUnavailable } = useAuth();

  const handleNavigate = (path: Route<string>) => {
    const leave = () => router.push(path);
    onClose();
    if (canLeave(leave)) leave();
  };

  const handleLogin = () => {
    onClose();
    openAuthPrompt({});
  };

  const iconClass = styles.speedDialFAB_menuIcon;

  return (
    <>
      {isAuthenticated ? (
        <>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={() => handleNavigate('/scenarios/new')}
          >
            <BookOpenText size={20} className={iconClass} />
            シナリオ登録
          </button>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={() => handleNavigate('/sessions/new' as Route)}
          >
            <CalendarPlus size={20} className={iconClass} />
            セッション募集
          </button>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={onScenarioSearch}
            aria-keyshortcuts={QUICK_SEARCH_KEY_SHORTCUTS}
          >
            <MagnifyingGlass size={20} className={iconClass} />
            シナリオ検索
            <ShortcutHint />
          </button>
          <hr className={styles.speedDialFAB_divider} />
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={onShare}
          >
            <ShareNetwork size={20} className={iconClass} />
            シェア
          </button>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={onFeedbackOpen}
          >
            <ChatText size={20} className={iconClass} />
            フィードバック
          </button>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={() => handleNavigate('/feedback' as Route)}
          >
            <ListBullets size={20} className={iconClass} />
            みんなのフィードバックを見る
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={onScenarioSearch}
            aria-keyshortcuts={QUICK_SEARCH_KEY_SHORTCUTS}
          >
            <MagnifyingGlass size={20} className={iconClass} />
            シナリオ検索
            <ShortcutHint />
          </button>
          <button
            type="button"
            className={styles.speedDialFAB_menuItem}
            onClick={onShare}
          >
            <ShareNetwork size={20} className={iconClass} />
            シェア
          </button>
          {isUnavailable ? null : (
            <button
              type="button"
              className={styles.speedDialFAB_menuItem}
              onClick={handleLogin}
            >
              <SignIn size={20} className={iconClass} />
              ログイン
            </button>
          )}
        </>
      )}
      <button
        type="button"
        className={styles.speedDialFAB_menuItem}
        onClick={() => handleNavigate('/recruitments')}
      >
        <Megaphone size={20} className={iconClass} />
        募集を探す
      </button>
      <hr className={styles.speedDialFAB_divider} />
      <button
        type="button"
        className={styles.speedDialFAB_menuItem}
        onClick={() => handleNavigate('/about' as Route)}
      >
        <Info size={20} className={iconClass} />
        サービスについて
      </button>
    </>
  );
};
