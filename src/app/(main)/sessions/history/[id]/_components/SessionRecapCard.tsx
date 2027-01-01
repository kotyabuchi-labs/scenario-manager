import { subtleHr } from '../../../[id]/styles';
import { isEmptyRecap } from '../schema';
import * as styles from './styles';

import { Card } from '@/components/elements/card/card';

import type { SessionRecapValues } from '../schema';

type SessionRecapCardProps = { recap: SessionRecapValues };

/** 書かれた結果と振り返り。書かれていないほうは出さない。 */
export const SessionRecapCard = ({
  recap,
  recap: { result, body },
}: SessionRecapCardProps) => (
  <Card padding="none" className={styles.recap_card}>
    {isEmptyRecap(recap) ? (
      <p className={styles.recap_empty}>まだありません</p>
    ) : null}
    {result === '' ? null : (
      <dl className={styles.recap_result}>
        <dt className={styles.recap_resultLabel}>結果</dt>
        <dd className={styles.recap_resultValue}>{result}</dd>
      </dl>
    )}
    {result === '' || body === '' ? null : <hr className={subtleHr} />}
    {body === '' ? null : <p className={styles.recap_body}>{body}</p>}
  </Card>
);

export type { SessionRecapCardProps };
