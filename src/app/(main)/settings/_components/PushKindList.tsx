import { useId } from 'react';

import { NotificationKindRow } from './NotificationKindRow';
import * as styles from './styles';

import type { NotificationKind } from './notificationKinds';

type PushKindListProps = {
  enabled: Record<NotificationKind, boolean>;
  saving: Partial<Record<NotificationKind, boolean>>;
  failures: Partial<Record<NotificationKind, string>>;
  onKindChange: (kind: NotificationKind, enabled: boolean) => void;
};

/** プッシュ通知で受け取る種類を、受け取る立場ごとに並べて切り替える。 */
export const PushKindList = ({
  enabled,
  saving,
  failures,
  onKindChange,
}: PushKindListProps) => {
  const participatingId = useId();
  const managingId = useId();
  const feedbackId = useId();

  return (
    <div className={styles.notificationKind_groups}>
      <section aria-labelledby={participatingId}>
        <h3 id={participatingId} className={styles.notificationKind_groupTitle}>
          参加するセッション
        </h3>
        <ul>
          {(
            [
              'PARTICIPATION',
              'SESSION_REQUEST',
              'DATE_DECISION',
              'SESSION_CHANGE',
              'VIDEO',
              'SESSION_DAY_BEFORE',
              'SESSION_HOUR_BEFORE',
              'SCHEDULE_NOT_SUBMITTED',
            ] as const
          ).map((kind) => (
            <NotificationKindRow
              key={kind}
              kind={kind}
              enabled={enabled[kind]}
              isSaving={saving[kind] ?? false}
              failureMessage={failures[kind]}
              onEnabledChange={(next) => onKindChange(kind, next)}
            />
          ))}
        </ul>
      </section>
      <div className={styles.notificationKind_column}>
        <section aria-labelledby={managingId}>
          <h3 id={managingId} className={styles.notificationKind_groupTitle}>
            主催するセッション
          </h3>
          <ul>
            {(['APPLICATION', 'DATE_NOT_CONFIRMED'] as const).map((kind) => (
              <NotificationKindRow
                key={kind}
                kind={kind}
                enabled={enabled[kind]}
                isSaving={saving[kind] ?? false}
                failureMessage={failures[kind]}
                onEnabledChange={(next) => onKindChange(kind, next)}
              />
            ))}
          </ul>
        </section>
        <section aria-labelledby={feedbackId}>
          <h3 id={feedbackId} className={styles.notificationKind_groupTitle}>
            フィードバック
          </h3>
          <ul>
            <NotificationKindRow
              kind="FEEDBACK"
              enabled={enabled.FEEDBACK}
              isSaving={saving.FEEDBACK ?? false}
              failureMessage={failures.FEEDBACK}
              onEnabledChange={(next) => onKindChange('FEEDBACK', next)}
            />
          </ul>
        </section>
      </div>
    </div>
  );
};
