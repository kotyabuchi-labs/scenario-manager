export const UPCOMING_GROUPS = [
  'all',
  'scheduled',
  'adjusting',
  'recruiting',
] as const;

export const UPCOMING_GROUP_LABELS = {
  all: 'すべて',
  scheduled: '参加予定',
  adjusting: '日程調整',
  recruiting: '募集中',
} as const satisfies Record<(typeof UPCOMING_GROUPS)[number], string>;

export const UPCOMING_LIST_GROUPS = [
  ...UPCOMING_GROUPS,
  'unscheduled',
] as const;

type UpcomingListGroup = (typeof UPCOMING_LIST_GROUPS)[number];

/** 一覧と詳細で、URL の条件から同じグループを表示する。 */
export const getUpcomingGroupVisibility = (
  group: (typeof UPCOMING_GROUPS)[number],
) =>
  ({
    showScheduled: group === 'all' || group === 'scheduled',
    unscheduledGroup:
      group === 'scheduled' ? null : group === 'all' ? 'unscheduled' : group,
  }) as const;

export const getUpcomingSectionTitle = (
  group: Exclude<UpcomingListGroup, 'all'>,
) =>
  group === 'scheduled' ? UPCOMING_GROUP_LABELS.scheduled : '日程調整・募集中';

export type { UpcomingListGroup };
