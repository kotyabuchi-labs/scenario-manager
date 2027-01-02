import { Warning } from '@phosphor-icons/react/ssr';

import { ChannelProgressBadge } from './ChannelProgressBadge';

import { Badge } from '@/components/elements/badge';

type ChannelStateBadgeProps = {
  isDeleting: boolean;
  /** 前に頼んだ削除が、途中で止まっているか */
  isDeletionFailed: boolean;
  /** 残っているチャンネルの数。0 なら、カテゴリだけが残っている */
  channelCount: number;
};

/** 作ったチャンネルが、いまどうなっているか */
export const ChannelStateBadge = ({
  isDeleting,
  isDeletionFailed,
  channelCount,
}: ChannelStateBadgeProps) => {
  if (isDeleting) return <ChannelProgressBadge>削除中</ChannelProgressBadge>;
  if (isDeletionFailed) {
    return (
      <Badge
        size="xs"
        variant="error"
        icon={<Warning size={12} weight="bold" aria-hidden="true" />}
      >
        {channelCount > 0 ? `残り ${channelCount}個` : 'カテゴリだけ残り'}
      </Badge>
    );
  }
  return (
    <Badge size="xs" variant="muted">
      作成済み
    </Badge>
  );
};
