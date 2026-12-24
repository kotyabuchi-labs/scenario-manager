import { NOTIFICATION_VIEWS } from '../../searchParams';

import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { toggleGroup } from '@/styled-system/recipes';

import type { NotificationViewMode } from '../../searchParams';

type NotificationViewFilterProps = {
  value: NotificationViewMode;
  onChange: (view: NotificationViewMode) => void;
};

const VIEW_LABELS = {
  unread: '未読だけ',
  all: 'すべて',
} as const satisfies Record<NotificationViewMode, string>;

/**
 * 「未読だけ / すべて」の切り替え。見た目は ToggleGroup と同じレシピを使い、
 * 選ばれているものを aria-pressed で伝える（a11y.filter-pressed）。
 */
export const NotificationViewFilter = ({
  value,
  onChange,
}: NotificationViewFilterProps) => {
  const classes = toggleGroup({
    variant: 'default',
    size: 'sm',
    itemWidth: 'hug',
  });
  return (
    <fieldset aria-label="表示する通知" className={`${classes.root} ${host}`}>
      <SelectionIndicator tone="white" />
      {NOTIFICATION_VIEWS.map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          data-state={value === view ? 'on' : 'off'}
          className={classes.item}
          onClick={() => onChange(view)}
        >
          {VIEW_LABELS[view]}
        </button>
      ))}
    </fieldset>
  );
};

export type { NotificationViewFilterProps };
