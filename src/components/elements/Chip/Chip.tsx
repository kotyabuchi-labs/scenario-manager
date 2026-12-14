import { X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { chip } from '@/styled-system/recipes';

type ChipProps = {
  /**
   * チップのラベル
   */
  label: string;

  /**
   * 選択状態
   */
  selected?: boolean;

  /**
   * クリック時のハンドラ
   */
  onClick?: () => void;

  /**
   * 削除ボタンを表示するか
   */
  removable?: boolean;

  /**
   * 削除時のハンドラ
   */
  onRemove?: () => void;

  /**
   * 無効化
   */
  disabled?: boolean;

  /**
   * 追加のクラス名
   */
  className?: string;
};

/**
 * チップコンポーネント
 *
 * 選択可能なタグ、フィルタなどに使用する。
 *
 * @example
 * // 基本的な使い方
 * <Chip label="CoC7版" selected onClick={() => {}} />
 *
 * @example
 * // 削除可能なチップ
 * <Chip label="ホラー" removable onRemove={() => {}} />
 */
export const Chip = ({
  label,
  selected = false,
  onClick,
  removable = false,
  onRemove,
  disabled = false,
  className,
}: ChipProps) => {
  const styles = chip({ selected });

  const handleRemove = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onRemove?.();
  };

  return (
    <span className={styles.root} data-disabled={disabled ? '' : undefined}>
      {/* 選べないチップ（削除だけのもの）は、押せる見た目のボタンにしない */}
      {isNil(onClick) ? (
        <span className={`${styles.button} ${className ?? ''}`}>{label}</span>
      ) : (
        <button
          type="button"
          className={`${styles.button} ${className ?? ''}`}
          aria-pressed={selected}
          disabled={disabled}
          onClick={onClick}
        >
          {label}
        </button>
      )}
      {removable && (
        <button
          type="button"
          className={styles.removeButton}
          aria-label={`${label}を削除`}
          disabled={disabled}
          onClick={handleRemove}
        >
          <X size={14} aria-hidden />
        </button>
      )}
    </span>
  );
};

export type { ChipProps };
