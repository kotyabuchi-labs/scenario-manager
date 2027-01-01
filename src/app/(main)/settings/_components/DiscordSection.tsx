'use client';

import { useEffect, useId } from 'react';
import { isNil } from 'ramda';

import { ChannelTemplatesEntry } from './ChannelTemplatesEntry';
import { DiscordDmSection } from './DiscordDmSection';
import { DiscordDmUnlinked } from './DiscordDmUnlinked';
import { LinkButton } from './LinkButton';
import { LinkFailure } from './LinkFailure';
import { hasLinkFailed } from './linkFailureMessage';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';

import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { Divider } from '@/components/elements/Divider';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { LinkResult } from '@/store/linkResult';
import type { SettingsViewModel } from '../viewModel';

type DiscordSectionProps = Pick<
  SettingsViewModel,
  'discordDmEnabled' | 'discordDmOptOuts' | 'channelTemplateCount'
> & {
  /** 連携している Discord のアカウント。連携していなければ null */
  discord: SettingsViewModel['loginMethods']['discord'];
  linkResult: LinkResult | null;
  isLinkStarting: boolean;
  onLink: () => void;
};

const { id, label } = SETTINGS_SECTIONS.discord;
const TITLE_ID = `${id}-title`;

/** Discord の連携が要る設定のまとまり。 */
export const DiscordSection = ({
  discordDmEnabled,
  discordDmOptOuts,
  channelTemplateCount,
  discord,
  linkResult,
  isLinkStarting,
  onLink,
}: DiscordSectionProps) => {
  const dmSwitchId = useId();
  const isJustLinked =
    !isNil(discord) &&
    linkResult?.status === 'linked' &&
    linkResult.provider === 'discord';

  // 押した「連携」が消えるので、使えるようになった設定へフォーカスを移す
  useEffect(() => {
    if (isJustLinked) document.getElementById(dmSwitchId)?.focus();
  }, [isJustLinked, dmSwitchId]);

  return (
    <section id={id} className={settings_section} aria-labelledby={TITLE_ID}>
      <div className={styles.discord_header}>
        <h2
          id={TITLE_ID}
          className={`${settings_sectionTitle} ${styles.section_heading}`}
        >
          <DiscordIcon size={20} aria-hidden />
          {label}
        </h2>
        {isNil(discord) ? (
          <LinkButton
            provider="discord"
            isStarting={isLinkStarting}
            hasFailed={hasLinkFailed(linkResult, 'discord')}
            onClick={onLink}
          />
        ) : (
          <span className={styles.discord_account}>
            {discord.accountName ?? '連携済み'}
          </span>
        )}
      </div>
      <LinkFailure linkResult={linkResult} section="discord" />
      <Divider />
      {isNil(discord) ? (
        <DiscordDmUnlinked />
      ) : (
        <DiscordDmSection
          discordDmEnabled={discordDmEnabled}
          discordDmOptOuts={discordDmOptOuts}
          inputId={dmSwitchId}
        />
      )}
      <Divider />
      <ChannelTemplatesEntry templateCount={channelTemplateCount} />
    </section>
  );
};
