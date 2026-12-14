import * as styles from './styles';

const MAX_VISIBLE_TITLES = 3;

type CalendarLegendProps = {
  isAvailabilityShown: boolean;
  availabilityTitles: readonly string[];
};

export const CalendarLegend = ({
  isAvailabilityShown,
  availabilityTitles,
}: CalendarLegendProps) => {
  const titles = availabilityTitles.slice(0, MAX_VISIBLE_TITLES).join('、');
  const remaining = availabilityTitles.length - MAX_VISIBLE_TITLES;
  const names = remaining > 0 ? `${titles} ほか ${remaining}卓` : titles;

  return (
    <div className={styles.legend_list}>
      <span className={styles.legend_item}>
        <span
          aria-hidden="true"
          className={styles.legend_swatch({ outlined: false })}
        />
        日程が決まったセッション
      </span>
      {isAvailabilityShown ? (
        <span className={styles.legend_item}>
          <span
            aria-hidden="true"
            className={styles.legend_swatch({ outlined: true })}
          />
          {names ? `出したスケジュール（${names}）` : '出したスケジュール'}
        </span>
      ) : null}
    </div>
  );
};
