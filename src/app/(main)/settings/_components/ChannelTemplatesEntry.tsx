import { ArrowRight } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { LinkButton } from '@/components/elements/link-button';

import type { SettingsViewModel } from '../viewModel';

type ChannelTemplatesEntryProps = {
  /** 自分のテンプレートの数。取得できなければ null */
  templateCount: SettingsViewModel['channelTemplateCount'];
};

const TITLE_ID = 'channel-templates-title';

/** Discord に作るチャンネルの構成を編集する画面への入口。 */
export const ChannelTemplatesEntry = ({
  templateCount,
}: ChannelTemplatesEntryProps) => (
  <section className={styles.channelTemplates} aria-labelledby={TITLE_ID}>
    <div className={styles.channelTemplates_row}>
      <h3 id={TITLE_ID} className={styles.discord_itemTitle}>
        チャンネル構成
      </h3>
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
