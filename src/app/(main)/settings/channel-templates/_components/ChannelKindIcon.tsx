import { Hash, SpeakerHigh } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

type ChannelKindIconProps = {
  kind: TemplateChannel['kind'];
};

/** チャンネルの種類を、Discord と同じ形のアイコンで示す。 */
export const ChannelKindIcon = ({ kind }: ChannelKindIconProps) => (
  <span
    role="img"
    aria-label={kind === 'text' ? 'テキストチャンネル' : 'ボイスチャンネル'}
    className={styles.row_kind}
  >
    {kind === 'text' ? (
      <Hash size={18} aria-hidden="true" />
    ) : (
      <SpeakerHigh size={18} aria-hidden="true" />
    )}
  </span>
);

export type { ChannelKindIconProps };
