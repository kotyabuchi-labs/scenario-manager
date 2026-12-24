'use client';

import { ToggleGroup as ArkToggleGroup } from '@ark-ui/react/toggle-group';

import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { toggleGroup } from '@/styled-system/recipes';

import type { ControlSize } from '@/styles/recipes/input';

export type ToggleItem = {
  /**
   * 値（識別子）
   */
  value: string;

  /**
   * 表示アイテム
   */
  item: React.ReactNode;

  /**
   * ラベル（アクセシビリティ用）
   */
  label?: string;
};

type ToggleGroupBaseProps = {
  'aria-label'?: string;
  disabled?: boolean;
  items: ToggleItem[];
  className?: string;
  variant?: 'default' | 'wrapped';
  /** 各項目の高さと角丸の段。既定は通常 sm、折り返し時 xs。 */
  size?: ControlSize;
  /** 項目の幅。既定は同じ幅にそろえる。文字の幅に合わせるときは hug。 */
  itemWidth?: 'equal' | 'hug';
};

export type ToggleGroupProps = ToggleGroupBaseProps & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (details: { value: string }) => void;
  multiple?: false;
};

export type MultipleToggleGroupProps = ToggleGroupBaseProps & {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (details: { value: string[] }) => void;
  multiple: true;
};

/**
 * トグルグループコンポーネント
 *
 * 複数のオプションから選択する。
 *
 * @example
 * <ToggleGroup
 *   defaultValue={['menu']}
 *   items={[
 *     { value: 'menu', icon: <Menu size={20} />, label: 'メニュー表示' },
 *     { value: 'list', icon: <List size={20} />, label: 'リスト表示' },
 *   ]}
 * />
 */
export const ToggleGroup = ({
  value,
  defaultValue,
  onValueChange,
  multiple,
  disabled = false,
  items,
  className,
  variant = 'default',
  size = variant === 'wrapped' ? 'xs' : 'sm',
  itemWidth = 'equal',
  'aria-label': ariaLabel,
}: ToggleGroupProps | MultipleToggleGroupProps) => {
  const classes = toggleGroup({ variant, size, itemWidth });
  return (
    <ArkToggleGroup.Root
      aria-label={ariaLabel}
      value={value ? (multiple ? value : [value]) : undefined}
      defaultValue={
        defaultValue ? (multiple ? defaultValue : [defaultValue]) : undefined
      }
      onValueChange={(details) => {
        if (onValueChange) {
          if (multiple) {
            onValueChange({ value: details.value });
          } else {
            onValueChange({ value: details.value[0] as string });
          }
        }
      }}
      multiple={multiple}
      disabled={disabled}
      className={`${classes.root} ${multiple ? '' : host} ${className ?? ''}`}
    >
      {!multiple && (
        <SelectionIndicator tone={variant === 'wrapped' ? 'raised' : 'white'} />
      )}
      {items.map((item) => (
        <ArkToggleGroup.Item
          key={item.value}
          value={item.value}
          aria-label={item.label ?? item.value}
          className={classes.item}
        >
          {item.item}
        </ArkToggleGroup.Item>
      ))}
    </ArkToggleGroup.Root>
  );
};
