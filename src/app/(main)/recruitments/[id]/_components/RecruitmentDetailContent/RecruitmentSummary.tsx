import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionLinkTypes,
} from '@/db/enum';
import { formatPlaytime } from '@/lib/formatters';
import {
  formatSessionDateLong,
  formatSessionTime,
  toSessionSchedule,
} from '@/lib/sessionSchedule';

import type { SessionDetailView } from '@/app/(main)/sessions/interface';

/** 開催日、定員、所要時間とツール名をまとめて表示する。 */
export const RecruitmentSummary = ({
  session,
}: {
  session: SessionDetailView;
}) => {
  const rows = toSessionSchedule(
    session.scheduleTimeBlocks,
    session.scheduleDate,
  );
  const hasCapacity = session.maxParticipantCount > 0;
  // 定員には GM の席も含まれ、GM が辞退しても減らないので、PL の席だけを数える。
  const playerCapacity =
    session.remainingSeatCount +
    session.participants.filter(
      ({ participantStatus, participantType }) =>
        participantStatus === ParticipantStatuses.CONFIRMED.value &&
        participantType === ParticipantTypes.PLAYER.value,
    ).length;
  const playtime = formatPlaytime(
    session.scenario?.minPlaytime,
    session.scenario?.maxPlaytime,
  );
  const linkNames = [
    ...new Set(
      session.links.map(({ linkType, label }) => {
        const customName =
          linkType === SessionLinkTypes.OTHER.value ? label?.trim() : null;
        return customName || SessionLinkTypes[linkType].label;
      }),
    ),
  ];
  const toolNames =
    linkNames.length > 0 ? linkNames : [session.tools?.trim() || '未設定'];

  return (
    <dl className={styles.summary}>
      <Card radius="md" padding="md" className={styles.summary_card}>
        <dt className={styles.summary_label}>開催日</dt>
        {rows.length === 0 ? (
          <dd className={styles.summary_value}>日程未定</dd>
        ) : (
          rows.map((row, index) => (
            <dd
              key={`${row.date}-${row.startTime}-${index}`}
              className={styles.summary_item}
            >
              <time dateTime={row.date} className={styles.summary_value}>
                {formatSessionDateLong(row.date)}
              </time>
              <span className={styles.summary_hint}>
                {formatSessionTime(row)}
              </span>
            </dd>
          ))
        )}
      </Card>
      <Card radius="md" padding="md" className={styles.summary_card}>
        <dt className={styles.summary_label}>空き</dt>
        <dd className={styles.summary_item}>
          <span className={styles.summary_value}>
            {hasCapacity ? `残り${session.remainingSeatCount}席` : '定員なし'}
          </span>
          {hasCapacity ? (
            <span className={styles.summary_hint}>
              PL {playerCapacity}人まで
            </span>
          ) : null}
        </dd>
      </Card>
      <Card radius="md" padding="md" className={styles.summary_card}>
        <dt className={styles.summary_label}>プレイ時間</dt>
        <dd className={styles.summary_value}>{playtime}</dd>
      </Card>
      <Card radius="md" padding="md" className={styles.summary_card}>
        <dt className={styles.summary_label}>ツール</dt>
        {toolNames.map((name, index) => (
          <dd
            key={name}
            className={index === 0 ? styles.summary_value : styles.summary_hint}
          >
            {name}
          </dd>
        ))}
      </Card>
    </dl>
  );
};
