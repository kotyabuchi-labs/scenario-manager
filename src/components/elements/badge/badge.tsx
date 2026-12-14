import { Pill, type PillProps, type PillTone } from '../Pill';

export type BadgeVariant =
  | 'success'
  | 'recruiting'
  | 'info'
  | 'warning'
  | 'error'
  | 'neutral'
  | 'muted'
  | 'subtle';

export type BadgeProps = {
  /**
   * バリアント
   * @default 'neutral'
   */
  variant?: BadgeVariant;

  /**
   * サイズ（xs: 役割、sm: 件数、md: 状態）
   * @default 'md'
   */
  size?: 'xs' | 'sm' | 'md';

  /**
   * ドットを表示するか
   * @default false
   */
  showDot?: boolean;

  /**
   * 子要素（テキスト）
   */
  children: React.ReactNode;

  /**
   * 追加のクラス名
   */
  className?: string | undefined;
} & Pick<PillProps, 'aria-hidden' | 'data-testid' | 'icon'>;

const toneByVariant: Record<BadgeVariant, PillTone> = {
  success: 'green',
  recruiting: 'pink',
  info: 'blue',
  warning: 'orange',
  error: 'red',
  neutral: 'gray',
  muted: 'muted',
  subtle: 'neutralSubtle',
};

/**
 * バッジコンポーネント
 *
 * 状態・件数・役割を表示する静的なラベル。
 *
 * @example
 * // 成功ステータス
 * <Badge variant="success">Active</Badge>
 *
 * @example
 * // ドット付きの状態
 * <Badge variant="warning" showDot>Pending</Badge>
 */
export const Badge = ({
  variant = 'neutral',
  size = 'md',
  showDot = false,
  children,
  className,
  'data-testid': dataTestId = 'badge',
  ...attributes
}: BadgeProps) => {
  return (
    <Pill
      tone={toneByVariant[variant]}
      size={size}
      dot={showDot}
      className={className}
      data-testid={dataTestId}
      {...attributes}
    >
      {children}
    </Pill>
  );
};
