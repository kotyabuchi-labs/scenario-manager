import { ArrowRight } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { LinkButton } from '@/components/elements/link-button';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { SettingsViewModel } from '../viewModel';

type ChannelTemplatesEntryProps = {
  /** 自分のテンプレートの数。取得できなければ null */
  templateCount: SettingsViewModel['channelTemplateCount'];
};

const { id, label } = SETTINGS_SECTIONS.channelTemplates;
const TITLE_ID = `${id}-title`;

/** Discord に作るチャンネルの構成を編集する画面への入口。 */
export const ChannelTemplatesEntry = ({
  templateCount,
}: ChannelTemplatesEntryProps) => (
  <section
    id={id}
    className={`${settings_section} ${styles.channelTemplates}`}
    aria-labelledby={TITLE_ID}
  >
    <div className={styles.channelTemplates_row}>
      <h2
        id={TITLE_ID}
        className={`${settings_sectionTitle} ${styles.section_heading}`}
      >
        <DiscordIcon size={20} aria-hidden />
        {label}
      </h2>
      {isNil(templateCount) ? null : (
        <Badge size="sm" variant="subtle">
          <span>
            <span className={styles.wideText}>自分のテンプレート </span>
            {templateCount}件
          </span>
        </Badge>
      )}
      <div className={styles.channelTemplates_link}>
        <LinkButton
          href="/settings/channel-templates"
          size="sm"
          variant="subtle"
          status="secondary"
        >
          <span className={styles.wideText}>テンプレートを編集</span>
          <ArrowRight aria-hidden="true" />
        </LinkButton>
      </div>
    </div>
  </section>
);
