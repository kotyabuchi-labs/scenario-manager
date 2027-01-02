import { ArrowClockwise } from '@phosphor-icons/react/ssr';

import { NewTabLabel } from './NewTabLabel';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { botAuthorizationUrl } from '@/lib/discordUrls';

import type { BotInvite } from '@/lib/discordUrls';

type BotSetupStepsProps = {
  botInvite: BotInvite;
  /** ほかに選べるサーバーが無く、Bot の追加が次にすることか */
  isOnlyChoice: boolean;
  isReloading: boolean;
  onReload: () => void;
};

/** 並んでいないサーバーで作れるようにする手順 */
export const BotSetupSteps = ({
  botInvite,
  isOnlyChoice,
  isReloading,
  onReload,
}: BotSetupStepsProps) => (
  // biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: list-style を消した一覧は、Safari が一覧として読み上げない
  <ol role="list" className={styles.setupSteps}>
    <li className={styles.setupSteps_item}>
      <span aria-hidden="true" className={styles.setupSteps_number}>
        1
      </span>
      <LinkButton
        href={botAuthorizationUrl(botInvite, null)}
        target="_blank"
        rel="noopener noreferrer"
        size="sm"
        variant={isOnlyChoice ? 'solid' : 'subtle'}
        status={isOnlyChoice ? 'primary' : 'secondary'}
      >
        <NewTabLabel>Botをサーバーに追加</NewTabLabel>
      </LinkButton>
    </li>
    <li className={styles.setupSteps_item}>
      <span aria-hidden="true" className={styles.setupSteps_number}>
        2
      </span>
      <span>
        Discordで <code className={styles.setupSteps_command}>/setup</code>{' '}
        を実行
      </span>
    </li>
    <li className={styles.setupSteps_item}>
      <span aria-hidden="true" className={styles.setupSteps_number}>
        3
      </span>
      <Button
        type="button"
        size="sm"
        variant="subtle"
        status="secondary"
        prefix={<ArrowClockwise aria-hidden="true" />}
        loading={isReloading}
        onClick={() => onReload()}
      >
        再読み込み
      </Button>
    </li>
  </ol>
);
