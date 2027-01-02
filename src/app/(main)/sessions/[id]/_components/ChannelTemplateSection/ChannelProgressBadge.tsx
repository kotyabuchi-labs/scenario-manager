import { SpinnerGap } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';

import type { PropsWithChildren } from 'react';

/** チャンネルを作っている・消している途中の札 */
export const ChannelProgressBadge = ({ children }: PropsWithChildren) => (
  <Badge
    size="xs"
    variant="info"
    icon={
      <SpinnerGap
        size={12}
        weight="bold"
        className={styles.progressBadge_spinner}
        aria-hidden="true"
      />
    }
  >
    {children}
  </Badge>
);
