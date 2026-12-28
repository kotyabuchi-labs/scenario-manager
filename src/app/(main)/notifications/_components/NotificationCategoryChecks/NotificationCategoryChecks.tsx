import { Check } from '@phosphor-icons/react/ssr';

import { filterByCategory } from '../../filterByCategory';
import { NOTIFICATION_CATEGORY_NAMES } from '../notificationCategoryNames';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { checkboxControl } from '@/components/elements/checkbox/styles';

import type { NotificationItem } from '../../interface';
import type { NotificationCategorySelection } from '../../searchParams';

type NotificationCategoryChecksProps = {
  notifications: NotificationItem[];
  selected: NotificationCategorySelection;
  onSelect: (category: NotificationCategorySelection) => void;
};

const CHECKS = ['session', 'feedback'] as const;
type CheckedCategory = (typeof CHECKS)[number];

const toSelection = (
  checked: readonly CheckedCategory[],
): NotificationCategorySelection =>
  checked.length === CHECKS.length ? 'all' : (checked[0] ?? 'none');

/** スマホなど、左の列を並べない幅で出す種類の絞り込み。最初はすべてにチェックが入っている。 */
export const NotificationCategoryChecks = ({
  notifications,
  selected,
  onSelect,
}: NotificationCategoryChecksProps) => {
  const checked = CHECKS.filter(
    (category) => selected === 'all' || selected === category,
  );

  return (
    <fieldset aria-label="表示する種類" className={styles.categoryChecks}>
      {CHECKS.map((category) => (
        // 見た目は Checkbox とそろえ、入力はネイティブにする（Ark の Checkbox の操作は、テスト台帳の抽出が追えない）
        <label key={category} className={styles.categoryChecks_item}>
          <input
            type="checkbox"
            checked={checked.includes(category)}
            onChange={(event) =>
              onSelect(
                toSelection(
                  CHECKS.filter((value) =>
                    value === category
                      ? event.target.checked
                      : checked.includes(value),
                  ),
                ),
              )
            }
            className={styles.categoryChecks_input}
          />
          <span
            aria-hidden="true"
            className={checkboxControl({ checked: checked.includes(category) })}
          >
            {checked.includes(category) && <Check size={14} />}
          </span>
          {NOTIFICATION_CATEGORY_NAMES[category]}
          <Badge size="sm" variant="muted">
            {filterByCategory(notifications, category).length}
          </Badge>
        </label>
      ))}
    </fieldset>
  );
};

export type { NotificationCategoryChecksProps };
