import { isNil } from 'ramda';

import * as styles from './styles';

import type { ReactNode } from 'react';

type StatTilesProps = {
  items: { label: string; value: ReactNode; note?: ReactNode }[];
};

/** ラベル・値・補足を対応づけて表示する。 */
export const StatTiles = ({ items }: StatTilesProps) => (
  <dl className={styles.stats}>
    {items.map(({ label, value, note }) => (
      <div key={label} className={styles.tile}>
        <dt className={styles.label}>{label}</dt>
        <dd className={styles.value}>
          {value}
          {isNil(note) ? null : <div className={styles.note}>{note}</div>}
        </dd>
      </div>
    ))}
  </dl>
);
