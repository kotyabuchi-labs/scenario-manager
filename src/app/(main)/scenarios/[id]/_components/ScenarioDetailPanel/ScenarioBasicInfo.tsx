import { isNil } from 'ramda';

import { getDistributionSource } from '../../distribution';
import { getHandoutText } from './handout';
import * as styles from './styles';

import { formatDateJst } from '@/lib/formatters';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

import type { ScenarioDetail } from '../../interface';

type ScenarioBasicInfoProps = {
  scenario: Pick<
    ScenarioDetail,
    'handoutType' | 'distributeUrl' | 'author' | 'createdAt'
  > & {
    system: Pick<ScenarioDetail['system'], 'name'>;
  };
};

/** シナリオの基本情報をタイルで表示する。 */
export const ScenarioBasicInfo = ({ scenario }: ScenarioBasicInfoProps) => {
  const { system, handoutType, distributeUrl, author, createdAt } = scenario;
  const distribution = getDistributionSource(distributeUrl);

  return (
    <dl className={styles.basicInfo}>
      <div className={styles.basicInfo_tile}>
        <dt className={styles.basicInfo_label}>システム</dt>
        <dd className={styles.basicInfo_value}>{system.name}</dd>
      </div>
      <div className={styles.basicInfo_tile}>
        <dt className={styles.basicInfo_label}>ハンドアウト</dt>
        <dd className={styles.basicInfo_value}>
          {getHandoutText(handoutType)}
        </dd>
      </div>
      {!isNil(distribution) && (
        <div className={styles.basicInfo_tile}>
          <dt className={styles.basicInfo_label}>配布</dt>
          <dd className={styles.basicInfo_value}>
            <a
              href={distribution.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${distribution.label}（別タブで開く）`}
              className={styles.basicInfo_link}
            >
              {distribution.label}
            </a>
          </dd>
        </div>
      )}
      {!isNil(author) && author.trim().length > 0 && (
        <div className={styles.basicInfo_tile}>
          <dt className={styles.basicInfo_label}>作者</dt>
          <dd className={styles.basicInfo_value}>{author}</dd>
        </div>
      )}
      <div className={styles.basicInfo_tile}>
        <dt className={styles.basicInfo_label}>登録日</dt>
        <dd className={styles.basicInfo_value}>
          <time dateTime={createdAt}>
            {formatDateJst(withUtcOffsetFallback(createdAt))}
          </time>
        </dd>
      </div>
    </dl>
  );
};
