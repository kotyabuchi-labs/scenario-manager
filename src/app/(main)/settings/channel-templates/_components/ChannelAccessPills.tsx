import { Repeat } from '@phosphor-icons/react/ssr';

import { AccessLabelPills } from './AccessLabelPills';
import { listAccessLabels } from './channelLabels';

import { Pill } from '@/components/elements/Pill';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

type ChannelAccessPillsProps = {
  channel: TemplateChannel;
};

/** PL の数だけ作るかと、チャンネルを見られる人の札。 */
export const ChannelAccessPills = ({ channel }: ChannelAccessPillsProps) => (
  <>
    {channel.isPerPlayer ? (
      <Pill
        tone="muted"
        size="xs"
        icon={<Repeat size={12} aria-hidden="true" />}
      >
        PLの数だけ
      </Pill>
    ) : null}
    <AccessLabelPills labels={listAccessLabels(channel)} />
  </>
);

export type { ChannelAccessPillsProps };
