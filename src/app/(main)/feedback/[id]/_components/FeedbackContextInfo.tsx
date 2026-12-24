import { useId } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { parseHttpUrl } from '@/lib/httpUrl';

import type { FeedbackDetail } from '../../interface';

const COMMIT_URL = 'https://github.com/kotyabuchi-labs/scenario-manager/commit';
const SHORT_COMMIT_LENGTH = 7;
const UNKNOWN = '不明';

type FeedbackContextInfoProps = {
  context: Pick<FeedbackDetail, 'pageUrl' | 'browserInfo' | 'appVersion'>;
};

/** 投稿を送ったときのページ・ブラウザ・アプリのコミット。運営だけに見せる。 */
export const FeedbackContextInfo = ({
  context: { pageUrl, browserInfo, appVersion },
}: FeedbackContextInfoProps) => {
  const headingId = useId();
  // ページの URL は送った人が書き換えられるので、開いてよい形のときだけリンクにする
  const pageHref = isNil(pageUrl) ? undefined : parseHttpUrl(pageUrl)?.href;
  const commit = appVersion?.slice(0, SHORT_COMMIT_LENGTH);

  return (
    <section aria-labelledby={headingId} className={styles.adminInfo}>
      <h3 id={headingId} className={styles.adminInfo_title}>
        送ったときの情報
      </h3>
      <dl className={styles.adminInfo_list}>
        <div className={styles.adminInfo_row}>
          <dt className={styles.adminInfo_label}>ページ</dt>
          <dd className={styles.adminInfo_value}>
            {isNil(pageHref) ? (
              (pageUrl ?? UNKNOWN)
            ) : (
              <a
                href={pageHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${pageUrl}（別タブで開く）`}
                className={styles.adminInfo_link}
              >
                {pageUrl}
                <ArrowSquareOut size={13} aria-hidden="true" />
              </a>
            )}
          </dd>
        </div>
        <div className={styles.adminInfo_row}>
          <dt className={styles.adminInfo_label}>ブラウザ</dt>
          <dd className={styles.adminInfo_value}>{browserInfo ?? UNKNOWN}</dd>
        </div>
        <div className={styles.adminInfo_row}>
          <dt className={styles.adminInfo_label}>コミット</dt>
          <dd className={styles.adminInfo_value}>
            {isNil(commit) ? (
              UNKNOWN
            ) : (
              <a
                href={`${COMMIT_URL}/${appVersion}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${commit}（別タブで開く）`}
                className={styles.adminInfo_link}
              >
                {commit}
                <ArrowSquareOut size={13} aria-hidden="true" />
              </a>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
};
