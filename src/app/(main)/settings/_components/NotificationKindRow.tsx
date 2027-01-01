import { useId } from 'react';
import { isNil } from 'ramda';

import { NotificationKindIcon } from './NotificationKindIcon';
import { NOTIFICATION_KIND_VIEWS } from './notificationKinds';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Switch } from '@/components/elements/switch';

import type { NotificationKind } from './notificationKinds';

type NotificationKindRowProps = {
  kind: NotificationKind;
  enabled: boolean;
  /** 保存を待っている間は切り替えを止める */
  isSaving?: boolean;
  failureMessage?: string | undefined;
  onEnabledChange: (enabled: boolean) => void;
};

/** 通知の1つの種類を受け取るかを切り替える行。 */
export const NotificationKindRow = ({
  kind,
  enabled,
  isSaving = false,
  failureMessage,
  onEnabledChange,
}: NotificationKindRowProps) => {
  const { label, timing, tone } = NOTIFICATION_KIND_VIEWS[kind];
  const inputId = useId();
  const labelId = useId();

  return (
    <li className={styles.notificationKind_row}>
      <span
        className={styles.notificationKind_icon({ tone })}
        aria-hidden="true"
      >
        <NotificationKindIcon kind={kind} />
      </span>
      <label
        id={labelId}
        htmlFor={inputId}
        className={styles.notificationKind_label}
      >
        {label}
        {isNil(timing) ? null : (
          <>
            {' '}
            <Badge size="sm" variant="subtle">
              {timing}
            </Badge>
          </>
        )}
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
          className={`${styles.notificationKind_failure} ${styles.status({ tone: 'error' })}`}
        >
          {failureMessage}
        </p>
      )}
    </li>
  );
};
