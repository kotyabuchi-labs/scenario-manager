import { isNil } from 'ramda';

import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { formatPlayerCount, formatPlaytime } from '@/lib/formatters';

import type { ScenarioDetail } from '../../interface';

type ScenarioStatsProps = {
  scenario: Pick<
    ScenarioDetail,
    'minPlayer' | 'maxPlayer' | 'minPlaytime' | 'maxPlaytime' | 'avgRating'
  >;
  /** 読み込めなかったときは null */
  playedCount: number | null;
};

const UNSET_STAT = '—';
const RATING_FRACTION_DIGITS = 1;

/** シナリオの人数・時間・評価・プレイ済み人数を表示する。 */
export const ScenarioStats = ({
  scenario,
  playedCount,
}: ScenarioStatsProps) => {
  const { minPlayer, maxPlayer, minPlaytime, maxPlaytime, avgRating } =
    scenario;
  const stats = [
    {
      label: 'プレイ人数',
      value:
        isNil(minPlayer) && isNil(maxPlayer)
          ? UNSET_STAT
          : formatPlayerCount(minPlayer, maxPlayer),
    },
    {
      label: '想定時間',
      value:
        isNil(minPlaytime) && isNil(maxPlaytime)
          ? UNSET_STAT
          : formatPlaytime(minPlaytime, maxPlaytime),
    },
    {
      label: '平均評価',
      value: isNil(avgRating)
        ? UNSET_STAT
        : avgRating.toFixed(RATING_FRACTION_DIGITS),
    },
    {
      label: 'プレイ済み',
      value: isNil(playedCount) ? UNSET_STAT : `${playedCount}人`,
    },
  ];

  return (
    <dl className={styles.stats}>
      {stats.map(({ label, value }) => (
        <Card key={label} className={styles.stats_card} padding="none">
          <dt className={styles.stats_label}>{label}</dt>
          <dd className={styles.stats_value}>{value}</dd>
        </Card>
      ))}
    </dl>
  );
};
