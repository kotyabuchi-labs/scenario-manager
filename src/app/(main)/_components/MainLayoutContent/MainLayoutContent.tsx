import { isNil } from 'ramda';

import { DesktopHeader } from '../DesktopHeader/DesktopHeader';
import { DiscordDmPrompt } from '../DiscordDmPrompt';
import { SignupModalWrapper } from '../SignupModalWrapper';
import { AuthPopupListener } from './AuthPopupListener';
import { PushMessageListener } from './PushMessageListener';
import { ResetListReturnPosition } from './ResetListReturnPosition';
import { StaleFormDraftCleaner } from './StaleFormDraftCleaner';
import * as styles from './styles';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BottomNav } from '@/components/blocks/BottomNav';
import { GlobalHeader } from '@/components/blocks/GlobalHeader';
import { RefetchNotificationsOnNavigation } from '@/components/blocks/NotificationBell';
import { ScenarioQuickSearchProvider } from '@/components/blocks/ScenarioQuickSearch';
import { SideMenu } from '@/components/blocks/SideMenu';
import { SpeedDialFAB } from '@/components/blocks/SpeedDialFAB';

import type { PropsWithChildren } from 'react';
import type { DiscordDmPromptProps } from '../DiscordDmPrompt';

type MainLayoutContentProps = PropsWithChildren<{
  isAuthenticated: boolean;
  /** 登録済みの利用者へのDM通知の確認。未ログイン・未登録なら null */
  discordDmPrompt: DiscordDmPromptProps | null;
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
  discordDmPrompt,
}: MainLayoutContentProps) => (
  <div className={styles.mainLayout_container}>
    <ResetListReturnPosition />
    <RefetchNotificationsOnNavigation />
    <AuthPopupListener />
    {isAuthenticated && <PushMessageListener />}
    <StaleFormDraftCleaner />
    <AuthPromptProvider>
      <ScenarioQuickSearchProvider>
        <SideMenu />
        <div className={styles.mainLayout_column}>
          <GlobalHeader />
          <DesktopHeader />
          <main className={styles.mainLayout_content}>{children}</main>
        </div>
        <BottomNav />
        <SpeedDialFAB isAuthenticated={isAuthenticated} />
        <SignupModalWrapper />
        {!isNil(discordDmPrompt) && (
          <DiscordDmPrompt key={discordDmPrompt.userId} {...discordDmPrompt} />
        )}
      </ScenarioQuickSearchProvider>
    </AuthPromptProvider>
  </div>
);
