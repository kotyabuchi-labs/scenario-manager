'use client';

import { useId, useState } from 'react';

import { MAX_PLAY_RECORDS } from '../playStats';
import { userDetailSections } from '../sections';
import * as styles from './styles';

import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import {
  PlayHistoryMonth,
  PlayHistoryMonths,
  PlayHistoryRow,
} from '@/components/blocks/PlayHistoryRow';
import { ToggleGroup } from '@/components/elements/toggle-group';
import { ParticipantTypes } from '@/db/enum';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { Route } from 'next';
import type { UserViewModel } from '../viewModel';

type PlayHistorySectionProps = Pick<UserViewModel, 'playHistory'>;

const ROLE_OPTIONS = [
  { value: 'all', item: 'すべて', label: 'すべて' },
  { value: ParticipantTypes.KEEPER.shortLabel, item: 'GM', label: 'GM' },
  { value: ParticipantTypes.PLAYER.shortLabel, item: 'PL', label: 'PL' },
];

/** 役割で表示を切り替え、該当する記録を開催年月ごとに表示する。 */
export const PlayHistorySection = ({
  playHistory: { months, isLimited },
}: PlayHistorySectionProps) => {
  const headingId = useId();
  const [role, setRole] = useState('all');
  const { id, label } = userDetailSections.history;
  const groups =
    role === 'all'
      ? months
      : months
          .map(({ heading, records }) => ({
            heading,
            records: records.filter((record) => record.role === role),
          }))
          .filter(({ records }) => records.length > 0);

  const history =
    groups.length > 0 ? (
      <PlayHistoryMonths>
        {groups.map(({ heading, records }) => (
          <PlayHistoryMonth key={heading} heading={heading} headingLevel="h3">
            {records.map((record) => (
              <PlayHistoryRow
                key={record.gameSessionId}
                href={`/sessions/${record.gameSessionId}` as Route}
                date={toSessionSchedule([], record.startsAt)[0]?.date}
                systemName={record.scenario?.systemName ?? null}
                title={
                  record.sessionName ||
                  record.scenario?.name ||
                  '無題のセッション'
                }
                participants={record.participants}
                durationMinutes={record.durationMinutes}
                roleLabel={record.role}
                sessionPhase={record.sessionPhase}
              />
            ))}
          </PlayHistoryMonth>
        ))}
      </PlayHistoryMonths>
    ) : (
      <p className={styles.section_empty}>
        この役割で遊んだセッションはまだありません。
      </p>
    );

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={styles.history_section}
    >
      <h2 id={headingId} className={browseDetailSectionTitle}>
        {label}
      </h2>
      <ToggleGroup
        aria-label="役割で絞り込む"
        itemWidth="hug"
        items={ROLE_OPTIONS}
        value={role}
        onValueChange={({ value }) => {
          // 選択中の項目をもう一度押しても、未選択にはしない
          if (ROLE_OPTIONS.some((option) => option.value === value)) {
            setRole(value);
          }
        }}
      />
      <div className={styles.history_body}>{history}</div>
      {isLimited && (
        <p className={styles.history_limitNotice}>
          新しい{MAX_PLAY_RECORDS}件を表示しています
        </p>
      )}
    </section>
  );
};
