import * as styles from '../styles';

type SeatMeterProps = {
  max: number;
  occupied: number;
};

/** プレイヤーの使用席数を、上限がある場合は席ごとの棒で表示する。 */
export const SeatMeter = ({ max, occupied }: SeatMeterProps) => {
  if (max === 0) {
    return <p className={styles.seatMeter_root}>プレイヤー {occupied}人</p>;
  }

  const filled = Math.min(occupied, max);
  const seats = Array.from({ length: max }, (_, index) => ({
    id: `seat-${index + 1}`,
    isOccupied: index < filled,
  }));

  return (
    <div className={styles.seatMeter_root}>
      <p className={styles.seatMeter_label} aria-hidden="true">
        <span>プレイヤーの席</span>
        <strong className={styles.seatMeter_count}>
          {occupied} / {max}
        </strong>
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: 席ごとの棒を描画するためカスタムのメーターを使う。 */}
      <div
        className={styles.seatMeter_segments}
        role="meter"
        aria-label="プレイヤーの席"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={filled}
        aria-valuetext={`${max}席中${occupied}席使用`}
      >
        {seats.map(({ id, isOccupied }) => (
          <span
            key={id}
            className={styles.seatMeter_segment}
            data-occupied={isOccupied ? '' : undefined}
          />
        ))}
      </div>
    </div>
  );
};
