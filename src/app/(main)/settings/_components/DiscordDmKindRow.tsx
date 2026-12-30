import { useId } from 'react';

import { DiscordDmKindIcon } from './DiscordDmKindIcon';
import { DISCORD_DM_KIND_VIEWS } from './discordDmKinds';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Switch } from '@/components/elements/switch';

import type { DiscordDmKind } from './schema';

type DiscordDmKindRowProps = {
  kind: DiscordDmKind;
  enabled: boolean;
  /** 保存を待っている間は切り替えを止める */
  isSaving?: boolean;
  failureMessage?: string | undefined;
  onEnabledChange: (enabled: boolean) => void;
};

/** Discord DM通知の1つの種類を受け取るかを切り替える行。 */
export const DiscordDmKindRow = ({
  kind,
  enabled,
  isSaving = false,
  failureMessage,
  onEnabledChange,
}: DiscordDmKindRowProps) => {
  const { label, timing, tone } = DISCORD_DM_KIND_VIEWS[kind];
  const inputId = useId();
  const labelId = useId();

  return (
    <li className={styles.discordDmKind_row}>
      <span className={styles.discordDmKind_icon({ tone })} aria-hidden="true">
        <DiscordDmKindIcon kind={kind} />
      </span>
      <label
        id={labelId}
        htmlFor={inputId}
        className={styles.discordDmKind_label}
      >
        {label}{' '}
        <Badge size="sm" variant="subtle">
          {timing}
        </Badge>
      </label>
      <Switch
        checked={enabled}
        readOnly={isSaving}
        onCheckedChange={({ checked }) => onEnabledChange(checked)}
        ariaLabelledBy={labelId}
        inputId={inputId}
        role="switch"
      />
      {failureMessage && (
        <p
          role="alert"
          className={`${styles.discordDmKind_failure} ${styles.discordDm_status({ tone: 'error' })}`}
        >
          {failureMessage}
        </p>
      )}
    </li>
  );
};
