import { SkeletonStatus } from './SkeletonStatus';
import * as styles from './styles';

export type SkeletonProps = {
  /**
   * バリアント
   * @default 'text'
   */
  variant?: 'text' | 'circle' | 'rectangle';

  /**
   * 幅
   * @default '100%'
   */
  width?: string | number;

  /**
   * 高さ
   */
  height?: string | number;

  /**
   * 行数（テキストバリアントのみ）
   * @default 1
   */
  lines?: number;

  /**
   * アニメーションを有効にするか
   * @default true
   */
  animate?: boolean;

  /**
   * アクセシビリティ属性を付与するか（プリセット内で使用する場合はfalse）
   * @default true
   */
  withA11y?: boolean;

  /**
   * 追加のクラス名
   */
  className?: string;
};

/**
 * スケルトンコンポーネント
 *
 * ローディング中のコンテンツプレースホルダーを表示する。
 *
 * @example
 * // テキスト
 * <Skeleton width={200} height={16} />
 *
 * @example
 * // 複数行テキスト
 * <Skeleton variant="text" lines={3} width={200} />
 *
 * @example
 * // 円形（アバター用）
 * <Skeleton variant="circle" width={48} height={48} />
 */
export const Skeleton = ({
  variant = 'text',
  width = '100%',
  height,
  lines = 1,
  animate = true,
  withA11y = true,
  className,
}: SkeletonProps) => {
  const baseStyle = animate
    ? styles.skeleton_baseAnimated
    : styles.skeleton_baseStatic;

  const getVariantStyle = () => {
    switch (variant) {
      case 'circle':
        return styles.skeleton_circle;
      case 'rectangle':
        return styles.skeleton_rectangle;
      default:
        return styles.skeleton_text;
    }
  };

  const formatSize = (value: string | number | undefined) =>
    typeof value === 'number' ? `${value}px` : value;

  const getLineStyle = (index: number) => {
    if (index === lines - 1) {
      return styles.skeleton_lineLastStyle;
    }
    if (index === lines - 2) {
      return styles.skeleton_lineSecondLastStyle;
    }
    return styles.skeleton_lineNormalStyle;
  };

  const shape =
    variant === 'text' && lines > 1 ? (
      <div
        className={`${styles.skeleton_linesContainer} ${className ?? ''}`}
        // biome-ignore lint/plugin: 最終行の 60% 幅の基準となる親幅は、追加クラスの幅より width を優先する。
        style={{ width: formatSize(width) }}
      >
        {Array.from({ length: lines }).map((_, index) => (
          <div
            /* biome-ignore lint/suspicious/noArrayIndexKey: 動的な行数のためインデックスキーが必要 */
            key={index}
            className={`${baseStyle} ${getVariantStyle()} ${getLineStyle(index)}`}
          />
        ))}
      </div>
    ) : (
      <div
        className={`${baseStyle} ${getVariantStyle()} ${className ?? ''}`}
        // biome-ignore lint/plugin: 円や矩形の寸法は props で決まり、追加のクラスに幅や高さがあってもこちらを優先する。
        style={{
          width: formatSize(width),
          height:
            formatSize(height) ||
            (variant === 'circle' ? formatSize(width) : '16px'),
        }}
      />
    );
  return withA11y ? (
    <SkeletonStatus label="読み込み中">{shape}</SkeletonStatus>
  ) : (
    shape
  );
};
