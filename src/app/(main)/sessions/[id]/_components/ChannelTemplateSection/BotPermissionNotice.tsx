import { SpinnerGap, Warning } from '@phosphor-icons/react/ssr';

import { NewTabLabel } from './NewTabLabel';
import * as styles from './styles';

import { LinkButton } from '@/components/elements/link-button';
import { botAuthorizationUrl } from '@/lib/discordUrls';

import type { BotPermissionCheck } from '@/workers/discord-bot/channels/types';

type BotPermissionNoticeProps = {
  /** danger は、足りなくて作成に失敗したとき */
  tone: 'neutral' | 'danger';
  title: string;
  guildId: string;
  botPermissions: BotPermissionCheck;
  /** 確かめ直している途中か */
  isChecking: boolean;
};

/** Bot に足りない権限と、追加する操作。読み上げの領域の中に置く */
export const BotPermissionNotice = ({
  tone,
  title,
  guildId,
  botPermissions: { missing, botInvite },
  isChecking,
}: BotPermissionNoticeProps) => (
  <div className={styles.permissionNotice({ tone })}>
    <span className={styles.permissionNotice_icon}>
      {isChecking ? (
        <SpinnerGap size={16} className={styles.spinner} aria-hidden="true" />
      ) : (
        <Warning size={16} aria-hidden="true" />
      )}
    </span>
    <div className={styles.permissionNotice_body}>
      <strong className={styles.permissionNotice_title}>{title}</strong>
      {/* biome-ignore lint/a11y/useSemanticElements: 下の role と同じ理由 */}
      <ul
        // biome-ignore lint/a11y/noRedundantRoles: list-style を消した一覧は、Safari が一覧として読み上げない
        role="list"
        aria-label="Botに足りない権限"
        className={styles.permissionNotice_list}
      >
        {missing.map((name) => (
          <li key={name} className={styles.permissionNotice_permission}>
            {name}
          </li>
        ))}
      </ul>
      <LinkButton
        href={botAuthorizationUrl(botInvite, guildId)}
        target="_blank"
        rel="noopener noreferrer"
        size="sm"
        variant="subtle"
        status="secondary"
      >
        <NewTabLabel>Botの権限を追加</NewTabLabel>
      </LinkButton>
    </div>
  </div>
);
