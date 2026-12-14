import { CaretDown } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { underlineLabel } from '@/styles/interaction';

type SessionLoadMoreProps = {
  onClick: () => void;
  disabled?: boolean;
  isLoading?: boolean;
};

/** セクション末尾に置く、一覧の追加読み込み用テキストボタン。 */
export const SessionLoadMore = ({
  onClick,
  disabled = false,
  isLoading = false,
}: SessionLoadMoreProps) => (
  <div className={styles.loadMore_container}>
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="group"
      onClick={onClick}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      suffix={<CaretDown size={14} aria-hidden="true" />}
    >
      <span className={underlineLabel}>
        {isLoading ? '読み込み中…' : 'もっと見る'}
      </span>
    </Button>
  </div>
);
