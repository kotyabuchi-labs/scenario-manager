import { SpinnerGap, Warning } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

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
  if (isDeleting) {
    return (
      <Badge
        size="xs"
        variant="info"
        icon={
          <SpinnerGap
            size={12}
            weight="bold"
            className={styles.stateBadge_spinner}
            aria-hidden="true"
          />
        }
      >
        削除中
      </Badge>
    );
  }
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
