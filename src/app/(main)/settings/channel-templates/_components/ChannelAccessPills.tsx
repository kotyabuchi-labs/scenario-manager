import { Repeat } from '@phosphor-icons/react/ssr';

import { listAccessLabels } from './channelLabels';
import * as styles from './styles';

import { Pill } from '@/components/elements/Pill';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

type ChannelAccessPillsProps = {
  channel: TemplateChannel;
};

/** PL の数だけ作るか、だれが見られて投稿できるかの札。 */
export const ChannelAccessPills = ({ channel }: ChannelAccessPillsProps) => (
  <>
    {channel.audience === 'per_player' ? (
      <Pill
        tone="muted"
        size="xs"
        icon={<Repeat size={12} aria-hidden="true" />}
      >
        PLの数だけ
      </Pill>
    ) : null}
    <span className={styles.row_access}>
      {listAccessLabels(channel).map((label) => (
        <Pill key={label} tone="neutralSubtle" size="xs">
          {label}
        </Pill>
      ))}
    </span>
  </>
);

export type { ChannelAccessPillsProps };
