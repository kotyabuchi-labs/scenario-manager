import { useId } from 'react';

import * as styles from './styles';

import { Switch } from '@/components/elements/switch';

/** Discord を連携していない人に出す、使えない DM 通知のスイッチ。 */
export const DiscordDmUnlinked = () => {
  const titleId = useId();
  const reasonId = useId();

  return (
    <div className={styles.discordDm_header}>
      <h3 id={titleId} className={styles.discord_itemTitle}>
        DM通知
      </h3>
      <span id={reasonId} className={styles.hiddenText}>
        Discordの連携が必要です
      </span>
      <div className={styles.discordDm_unlinkedSwitch}>
        <Switch
          checked={false}
          ariaDisabled
          ariaLabelledBy={titleId}
          ariaDescribedBy={reasonId}
          role="switch"
        />
      </div>
    </div>
  );
};
