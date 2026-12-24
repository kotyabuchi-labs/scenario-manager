import { useId, useMemo } from 'react';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import { isNil } from 'ramda';

import { buildDayTimeline, commonLaneName } from './buildDayTimeline';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';
import { jst } from '@/lib/jst';

import type { CSSProperties } from 'react';
import type { BuildDayTimelineInput } from './buildDayTimeline';

type DayTimelineProps = BuildDayTimelineInput;

const unavailableMessage = 'この日は参加できません';

type TimelineScaleStyle = CSSProperties & {
  '--day-timeline-tick-count': number;
};

type TimelineBarStyle = CSSProperties & {
  '--day-timeline-bar-left': string;
  '--day-timeline-bar-width': string;
};

/** 選んだ日に参加できる時間を、全員の共通部分と参加者ごとの帯で表示する。 */
export const DayTimeline = ({
  date,
  members,
  blocks,
  withdrawnMembers,
}: DayTimelineProps) => {
  const headingId = useId();
  const dateLabel = format(date, 'M月d日（EEE）', { ...jst, locale: ja });
  const { ticks, commonBars, lanes, withdrawnLanes } = useMemo(
    () => buildDayTimeline({ date, members, blocks, withdrawnMembers }),
    [date, members, blocks, withdrawnMembers],
  );
  const scaleStyle: TimelineScaleStyle = {
    '--day-timeline-tick-count': ticks.length,
  };
  const hasRequiredMembers = members.some(({ isRequired }) => isRequired);
  const rows = [
    {
      id: 'common',
      name: commonLaneName,
      tone: 'common' as const,
      note: null,
      bars: commonBars,
      emptyMessage: hasRequiredMembers
        ? '全員がそろう時間はありません'
        : '必須参加者がいません',
    },
    ...lanes.map(({ member, bars }) => ({
      id: member.userId,
      name: member.userName,
      tone: member.isRequired ? ('required' as const) : ('spectator' as const),
      note: member.isRequired ? null : ParticipantTypes.SPECTATOR.shortLabel,
      bars,
      emptyMessage: member.hasSubmitted
        ? unavailableMessage
        : 'まだ提出していません',
    })),
    ...withdrawnLanes.map(({ member, bars }) => ({
      id: member.userId,
      name: member.userName,
      tone: 'withdrawn' as const,
      note: ParticipantStatuses.WITHDRAWN.label,
      bars,
      emptyMessage: unavailableMessage,
    })),
  ];

  return (
    <BrowsePanel aria-labelledby={headingId}>
      <BrowsePanelHeader
        id={headingId}
        title={`${dateLabel}の参加できる時間`}
        {...(hasRequiredMembers
          ? { description: '濃い帯は全員がそろう時間' }
          : {})}
      />
      <div className={styles.dayTimeline_frame}>
        {/* 名前の列は横に動かす領域の外に置き、帯を動かしても見えたままにする。
            読み上げは帯のラベル（名前を含む）で伝えるので、この列は見た目だけ */}
        <div aria-hidden="true" className={styles.dayTimeline_names}>
          <span className={styles.dayTimeline_tickSpacer} />
          {rows.map(({ id, name, tone, note }) => (
            <span
              key={id}
              className={styles.dayTimeline_name({ tone })}
              title={name}
            >
              <span className={styles.dayTimeline_nameText}>{name}</span>
              {isNil(note) ? null : (
                <>
                  {' '}
                  <Badge size="xs" variant="subtle">
                    {note}
                  </Badge>
                </>
              )}
            </span>
          ))}
        </div>
        <section
          aria-label="参加できる時間の一覧"
          className={styles.dayTimeline_scroll}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: スクロール可能な領域にキーボードアクセスを提供
          tabIndex={0}
        >
          <div
            className={styles.dayTimeline_chart}
            // biome-ignore lint/plugin: 実行時の目盛り数を CSS 変数で注入する
            style={scaleStyle}
          >
            <div aria-hidden="true" className={styles.dayTimeline_ticks}>
              {ticks.map(({ minute, label }) => (
                <span key={minute} className={styles.dayTimeline_tick}>
                  {label}
                </span>
              ))}
            </div>
            <ul className={styles.dayTimeline_lanes}>
              {rows.map(({ id, name, tone, note, bars, emptyMessage }) => (
                <li key={id} className={styles.dayTimeline_lane}>
                  <div className={styles.dayTimeline_track}>
                    {bars.length === 0 ? (
                      <span className={styles.dayTimeline_empty}>
                        {/* 帯が無い行は名前を読み上げで補う */}
                        <span className={styles.srOnly}>
                          {isNil(note) ? name : `${name} ${note}`}：
                        </span>
                        {emptyMessage}
                      </span>
                    ) : (
                      bars.map(({ start, end, label, left, width }) => {
                        const position: TimelineBarStyle = {
                          '--day-timeline-bar-left': `${left}%`,
                          '--day-timeline-bar-width': `${width}%`,
                        };

                        return (
                          <span
                            key={`${start}-${end}`}
                            role="img"
                            aria-label={label}
                            className={styles.dayTimeline_bar({ tone })}
                            // biome-ignore lint/plugin: 実行時の位置と幅の割合を CSS 変数で注入する
                            style={position}
                          />
                        );
                      })
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </BrowsePanel>
  );
};

export type { DayTimelineProps };
