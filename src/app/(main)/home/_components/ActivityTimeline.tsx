import { useId } from 'react';
import { Check, Stack, Star, UserPlus } from '@phosphor-icons/react/ssr';

import { SECTION_LOAD_ERROR } from '../messages';
import * as styles from '../styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Tabs } from '@/components/elements/tabs';
import { formatRelativeTime } from '@/lib/formatters';

import type { ActivityItem, ActivityTimelineProps } from '../interface';

const ACTIVITY_DISPLAY_LIMIT = 5;

const ACTIVITY_TABS = [
  { value: 'all', label: 'すべて', emptyLabel: '最近の' },
  { value: 'session', label: 'セッション', emptyLabel: 'セッションの' },
  { value: 'scenario', label: 'シナリオ', emptyLabel: 'シナリオの' },
] as const;

type ActivityGroup = Exclude<(typeof ACTIVITY_TABS)[number]['value'], 'all'>;

const activityConfig: Record<
  ActivityItem['type'],
  {
    group: ActivityGroup;
    label: string;
    icon: typeof UserPlus;
    iconCircleStyle: string;
  }
> = {
  participant_joined: {
    group: 'session',
    label: '参加',
    icon: UserPlus,
    iconCircleStyle: styles.activity_iconCircleBlue,
  },
  session_completed: {
    group: 'session',
    label: 'セッション完了',
    icon: Check,
    iconCircleStyle: styles.activity_iconCircleGreen,
  },
  scenario_updated: {
    group: 'scenario',
    label: 'シナリオ更新',
    icon: Stack,
    iconCircleStyle: styles.activity_iconCircleDefault,
  },
  review_created: {
    group: 'scenario',
    label: 'レビュー',
    icon: Star,
    iconCircleStyle: styles.activity_iconCirclePink,
  },
};

/** 新着順のアクティビティを、選んだタブごとに最大5件表示する。 */
const getActivityTabs = (activities: ActivityItem[]) =>
  ACTIVITY_TABS.map(({ value, label, emptyLabel }) => {
    const items = (
      value === 'all'
        ? activities
        : activities.filter(({ type }) => activityConfig[type].group === value)
    ).slice(0, ACTIVITY_DISPLAY_LIMIT);

    return {
      value,
      label,
      content:
        items.length === 0 ? (
          <p className={styles.activity_empty}>
            {emptyLabel}アクティビティはありません
          </p>
        ) : (
          <ol className={styles.activity_list}>
            {items.map((activity) => {
              const {
                icon: Icon,
                iconCircleStyle,
                label: activityLabel,
              } = activityConfig[activity.type];
              return (
                <li key={activity.id} className={styles.activity_item}>
                  <span className={iconCircleStyle} aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <div className={styles.activity_details}>
                    <span className={styles.activity_label}>
                      {activityLabel}
                    </span>
                    <p className={styles.activity_text}>
                      {activity.description}
                    </p>
                    <time
                      className={styles.activity_timestamp}
                      dateTime={activity.timestamp}
                    >
                      {formatRelativeTime(activity.timestamp)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        ),
    };
  });

export const ActivityTimeline = ({ activities }: ActivityTimelineProps) => {
  const headingId = useId();
  return (
    <BrowsePanel aria-labelledby={headingId}>
      <div className={styles.activity_content}>
        <BrowsePanelHeader id={headingId} title="最近のアクティビティ" />
        {activities ? (
          <Tabs
            variant="segmented"
            selectionShadow="none"
            defaultValue="all"
            listLabel="アクティビティの絞り込み"
            items={getActivityTabs(activities)}
          />
        ) : (
          <p className={styles.activity_empty}>{SECTION_LOAD_ERROR}</p>
        )}
      </div>
    </BrowsePanel>
  );
};
