import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

type RouteErrorProps = {
  message: string;
  onRetry: () => void;
  /** 再試行の結果を待っているか */
  pending?: boolean;
};

/** ルートの error.tsx で、取得に失敗したことと再試行のボタンを面の中に出す。 */
export const RouteError = ({
  message,
  onRetry,
  pending = false,
}: RouteErrorProps) => (
  <BrowsePanel layout="detail">
    <div role="alert" className={styles.routeError_notice}>
      <p>{message}</p>
      <Button
        type="button"
        variant="outline"
        status="secondary"
        size="sm"
        onClick={onRetry}
        loading={pending}
      >
        再試行
      </Button>
    </div>
  </BrowsePanel>
);
