'use client';

import { useRef } from 'react';

import { AccountSection } from './AccountSection';
import { ChannelTemplatesEntry } from './ChannelTemplatesEntry';
import { DiscordDmSection } from './DiscordDmSection';
import { PolicyLinks } from './PolicyLinks';
import { PushSection } from './PushSection';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';
import { ToneSection } from './ToneSection';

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

/** 配色・通知・チャンネル構成・アカウントをまとめた、アプリの使い方の設定。変更はその場で保存する。 */
export const AppSettings = ({
  isPushRegistered,
  pushOptOuts,
  discordDmEnabled,
  discordDmOptOuts,
  channelTemplateCount,
  account,
}: AppSettingsProps) => {
  const viewportRef = useRef<HTMLDivElement>(null);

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
              <DiscordDmSection
                discordDmEnabled={discordDmEnabled}
                discordDmOptOuts={discordDmOptOuts}
              />
              <ChannelTemplatesEntry templateCount={channelTemplateCount} />
              <AccountSection {...account} />
              <PolicyLinks />
            </div>
          </BrowsePanel>
        </div>
      </div>
    </div>
  );
};
