import { ArrowRight } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { LinkButton } from '@/components/elements/link-button';

type ChannelTemplatesEntryProps = {
  /** 自分のテンプレートの数。取得できなければ null */
  templateCount: number | null;
};

/** Discord に作るチャンネルの構成を編集する画面への入口。 */
export const ChannelTemplatesEntry = ({
  templateCount,
}: ChannelTemplatesEntryProps) => (
  <section
    className={styles.form_section}
    aria-labelledby="profile-channel-templates-title"
  >
    <div className={styles.channelTemplates_header}>
      <DiscordIcon size={20} aria-hidden />
      <h2 id="profile-channel-templates-title" className={styles.section_title}>
        チャンネル構成
      </h2>
      {isNil(templateCount) ? null : (
        <Badge size="sm" variant="subtle">
          自分のテンプレート {templateCount}件
        </Badge>
      )}
    </div>
    <div className={styles.account_actions}>
      <LinkButton
        href="/profile/channel-templates"
        size="sm"
        variant="subtle"
        status="secondary"
      >
        テンプレートを編集
        <ArrowRight aria-hidden="true" />
      </LinkButton>
    </div>
  </section>
);

export type { ChannelTemplatesEntryProps };
