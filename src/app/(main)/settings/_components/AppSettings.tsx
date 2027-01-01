'use client';

import { useRef } from 'react';

import { AccountSection } from './AccountSection';
import { DiscordSection } from './DiscordSection';
import { PolicyLinks } from './PolicyLinks';
import { PushSection } from './PushSection';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';
import { ToneSection } from './ToneSection';
import { useLinkAccount } from './useLinkAccount';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SectionToc } from '@/components/blocks/SectionToc';
import {
  settings_editor,
  settings_grid,
  settings_sections,
  settings_shell,
  settings_title,
} from '@/styles/settingsPage';

import type { SettingsViewModel } from '../viewModel';

type AppSettingsProps = Omit<SettingsViewModel, 'status'>;

const tocSections = Object.values(SETTINGS_SECTIONS);

/** 配色・Discord連携・アカウントをまとめた、アプリの使い方の設定。変更はその場で保存する。 */
export const AppSettings = ({
  isPushRegistered,
  pushOptOuts,
  discordDmEnabled,
  discordDmOptOuts,
  channelTemplateCount,
  loginMethods,
  account,
}: AppSettingsProps) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { result: linkResult, starting, link } = useLinkAccount();

  return (
    <div className={settings_shell}>
      <div className={settings_grid}>
        <div className={styles.toc}>
          <h1 className={settings_title}>アプリ設定</h1>
          <div className={styles.toc_nav}>
            <SectionToc
              sections={tocSections}
              appearance="rows"
              scrollViewportRef={viewportRef}
            />
          </div>
        </div>
        <div className={settings_editor}>
          <BrowsePanel layout="list" viewportRef={viewportRef}>
            <div className={settings_sections}>
              <ToneSection />
              <PushSection
                isPushRegistered={isPushRegistered}
                pushOptOuts={pushOptOuts}
              />
              <DiscordSection
                discordDmEnabled={discordDmEnabled}
                discordDmOptOuts={discordDmOptOuts}
                channelTemplateCount={channelTemplateCount}
                discord={loginMethods.discord}
                linkResult={linkResult}
                isLinkStarting={starting?.section === 'discord'}
                onLink={() => link('discord', 'discord')}
              />
              <AccountSection
                {...account}
                loginMethods={loginMethods}
                linkResult={linkResult}
                startingProvider={
                  starting?.section === 'account' ? starting.provider : null
                }
                onLink={(provider) => link(provider, 'account')}
              />
              <PolicyLinks />
            </div>
          </BrowsePanel>
        </div>
      </div>
    </div>
  );
};
