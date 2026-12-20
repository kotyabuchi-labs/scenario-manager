import { DesktopHeader } from '../DesktopHeader/DesktopHeader';
import { SignupModalWrapper } from '../SignupModalWrapper';
import { AuthPopupListener } from './AuthPopupListener';
import { ResetListReturnPosition } from './ResetListReturnPosition';
import * as styles from './styles';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BottomNav } from '@/components/blocks/BottomNav';
import { GlobalHeader } from '@/components/blocks/GlobalHeader';
import { RefetchNotificationsOnNavigation } from '@/components/blocks/NotificationBell';
import { SideMenu } from '@/components/blocks/SideMenu';
import { SpeedDialFAB } from '@/components/blocks/SpeedDialFAB';

import type { PropsWithChildren } from 'react';

type MainLayoutContentProps = PropsWithChildren<{
  isAuthenticated: boolean;
  /** PC ヘッダーのユーザーメニューから呼ぶログアウトの Server Action */
  onLogout: () => Promise<void>;
}>;

/**
 * 実画面とページStoryで共有するアプリケーションの外枠。
 *
 * PC（lg以上）は SideMenu・DesktopHeader・メイン領域、モバイル・タブレットは
 * GlobalHeader・メイン領域・BottomNav・SpeedDialFAB で構成する（各ヘッダーは担当外の幅で非表示）。
 */
export const MainLayoutContent = ({
  children,
  isAuthenticated,
  onLogout,
}: MainLayoutContentProps) => (
  <div className={styles.mainLayout_container}>
    <ResetListReturnPosition />
    <RefetchNotificationsOnNavigation />
    <AuthPopupListener />
    <AuthPromptProvider>
      <SideMenu />
      <div className={styles.mainLayout_column}>
        <GlobalHeader />
        <DesktopHeader onLogout={onLogout} />
        <main className={styles.mainLayout_content}>{children}</main>
      </div>
      <BottomNav />
      <SpeedDialFAB isAuthenticated={isAuthenticated} />
      <SignupModalWrapper />
    </AuthPromptProvider>
  </div>
);
