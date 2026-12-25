import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

type SearchFailureProps = {
  message: string;
  onRetry: () => void;
};

/** 作成フォームの中の検索に失敗したことと、同じ条件で検索し直すボタンを出す。 */
export const SearchFailure = ({ message, onRetry }: SearchFailureProps) => (
  <div role="alert" className={styles.searchFailure_container}>
    <p>{message}</p>
    <Button
      type="button"
      variant="outline"
      status="secondary"
      size="sm"
      onClick={onRetry}
    >
      再試行
    </Button>
  </div>
);

export type { SearchFailureProps };
