import { isNil } from 'ramda';

import { AccessIcon } from './AccessIcon';
import { ACCESS_NAMES } from './channelLabels';
import * as styles from './styles';

import { Pill } from '@/components/elements/Pill';

import type { AccessLabel } from './channelLabels';

type AccessLabelPillsProps = {
  labels: AccessLabel[];
};

/** チャンネルを見られる人と、できることの札。 */
export const AccessLabelPills = ({ labels }: AccessLabelPillsProps) => (
  <span className={styles.row_access}>
    {labels.map(({ who, access }) => (
      <Pill key={who} tone="neutralSubtle" size="xs">
        {isNil(access) ? (
          who
        ) : (
          <span className={styles.accessLabel}>
            {`${who} `}
            <AccessIcon access={access} />
            {ACCESS_NAMES[access]}
          </span>
        )}
      </Pill>
    ))}
  </span>
);

export type { AccessLabelPillsProps };
