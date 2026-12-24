import { WarningCircle } from '@phosphor-icons/react/ssr';

import { FAILURE_TEXTS } from './failureTexts';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

import type { SummaryFailure } from './useNotificationSummary';

type SummaryFailureNoticeProps = {
  failure: SummaryFailure;
  isRetrying: boolean;
  onRetry: () => void;
};

/** パネルで、通知を確認できなかったことを知らせる。前に取得した通知があれば、その上に帯で出す。 */
export const SummaryFailureNotice = ({
  failure,
  isRetrying,
  onRetry,
}: SummaryFailureNoticeProps) => {
  // 再試行がもう一度失敗したことも読み上げで伝わるよう、待つ間は文を入れ替える
  const { message, retrying } = FAILURE_TEXTS[failure];
  const text = isRetrying ? retrying : message;
  const retryButton = (
    <Button
      type="button"
      variant="outline"
      status="secondary"
      size="sm"
      loading={isRetrying}
      onClick={onRetry}
    >
      再試行
    </Button>
  );

  return failure === 'initial' ? (
    <div className={styles.failure_empty}>
      <p role="alert">{text}</p>
      {retryButton}
    </div>
  ) : (
    <div className={styles.failure_strip}>
      <WarningCircle
        size={16}
        aria-hidden="true"
        className={styles.failure_icon}
      />
      <output className={styles.failure_message}>{text}</output>
      {retryButton}
    </div>
  );
};
