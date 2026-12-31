'use client';

import { Portal } from '@ark-ui/react/portal';
import {
  Select as ArkSelect,
  createListCollection,
  type SelectRootProps,
  type SelectValueChangeDetails,
} from '@ark-ui/react/select';
import { CaretDown, Check, Square } from '@phosphor-icons/react/ssr';

import { createStyleContext } from '@/lib/create-style-context';
import { type SelectVariantProps, select } from '@/styled-system/recipes';

import type { ComponentPropsWithoutRef } from 'react';
import type { ControlSize, FieldFocusStyle } from '@/styles/recipes/input';

const { withProvider, withContext } = createStyleContext(select);

// Styled components
const Root = withProvider<
  HTMLDivElement,
  SelectRootProps<SelectItem> & SelectVariantProps
>(ArkSelect.Root, 'root');

const Trigger = withContext<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof ArkSelect.Trigger>
>(ArkSelect.Trigger, 'trigger');

const ValueText = withContext<
  HTMLSpanElement,
  ComponentPropsWithoutRef<typeof ArkSelect.ValueText>
>(ArkSelect.ValueText, 'valueText');

const Indicator = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.Indicator>
>(ArkSelect.Indicator, 'indicator');

const Positioner = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.Positioner>
>(ArkSelect.Positioner, 'positioner');

const Content = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.Content>
>(ArkSelect.Content, 'content');

const Item = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.Item>
>(ArkSelect.Item, 'item');

const ItemText = withContext<
  HTMLSpanElement,
  ComponentPropsWithoutRef<typeof ArkSelect.ItemText>
>(ArkSelect.ItemText, 'itemText');

const ItemGroup = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.ItemGroup>
>(ArkSelect.ItemGroup, 'itemGroup');

const ItemGroupLabel = withContext<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ArkSelect.ItemGroupLabel>
>(ArkSelect.ItemGroupLabel, 'itemGroupLabel');

type SelectItem = {
  label: string;
  value: string;
  disabled?: boolean;
  /** 選択肢の右端に添える補足 */
  note?: string;
  /** 選択肢の2行目に出す説明 */
  description?: string;
  /** 選択肢をまとめる見出し。付けるときは、すべての選択肢に付ける */
  group?: string;
};

type SelectVariant = 'form' | 'minimal' | 'subtle';

type SelectProps = {
  /** 選択肢リスト */
  items: SelectItem[];
  /** 選択中の値（配列形式） */
  value?: string[];
  /** 値変更時のコールバック */
  onValueChange?: (details: SelectValueChangeDetails<SelectItem>) => void;
  /** プレースホルダー */
  placeholder?: string;
  /** 無効状態 */
  disabled?: boolean;
  /** 入力要素の名前 */
  name?: string;
  /** 複数選択を許可 */
  multiple?: boolean;
  /** スタイルバリアント: form（灰色背景）/ minimal（白背景）/ subtle（補助操作） */
  variant?: SelectVariant;
  /** 高さと角丸の段。既定は md。 */
  size?: ControlSize;
  /** リングに加えてフォーカス時に線と背景を変える場合は field。 */
  focusStyle?: FieldFocusStyle;
  /** 閉じた欄の右端に添える、選択中の値の補足 */
  valueNote?: string | undefined;
  /** トリガー先頭に表示するアイコン等 */
  prefix?: React.ReactNode;
  /** トリガーボタンのアクセシブル名 */
  'aria-label'?: string;
  /** トリガーボタンに結び付ける説明やエラーの ID */
  'aria-describedby'?: string | undefined;
} & Omit<
  SelectRootProps<SelectItem>,
  // prefix はHTML標準属性(string)と衝突するため除外して独自定義を優先する
  'collection' | 'value' | 'onValueChange' | 'multiple' | 'prefix'
>;

/**
 * セレクトコンポーネント
 *
 * Ark UI Selectをベースに、プロジェクトのデザインシステムに合わせてスタイリング
 *
 * @example
 * const items = [
 *   { label: 'React', value: 'react' },
 *   { label: 'Vue', value: 'vue' },
 * ];
 *
 * <Select
 *   items={items}
 *   value={value}
 *   onValueChange={(details) => setValue(details.value)}
 *   placeholder="フレームワークを選択"
 * />
 */
export const Select = ({
  items,
  value,
  onValueChange,
  placeholder = '選択してください',
  disabled,
  name,
  multiple = false,
  variant = 'form',
  size,
  focusStyle,
  valueNote,
  prefix,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: SelectProps) => {
  const collection = createListCollection({
    items,
    groupBy: ({ group = '' }) => group,
  });

  return (
    <Root
      collection={collection}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      name={name}
      multiple={multiple}
      variant={variant}
      size={size}
      focusStyle={focusStyle}
      {...rest}
    >
      {/* フォーム送信用の隠しネイティブ<select>にもラベルを付与（axe select-name違反対策） */}
      <ArkSelect.HiddenSelect aria-label={ariaLabel} />
      <ArkSelect.Control>
        <Trigger
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          data-multiple={multiple || undefined}
        >
          {prefix && (
            <span data-prefix aria-hidden="true">
              {prefix}
            </span>
          )}
          <ValueText placeholder={placeholder} />
          {valueNote && <span data-note>{valueNote}</span>}
          <Indicator>
            <CaretDown size={16} />
          </Indicator>
        </Trigger>
      </ArkSelect.Control>
      <Portal>
        <Positioner>
          <Content data-multiple={multiple || undefined}>
            {collection.group().map(([group, groupItems]) => {
              const options = groupItems.map((item) => (
                <Item key={item.value} item={item}>
                  {multiple && (
                    <span aria-hidden="true">
                      <Square size={16} data-icon="unchecked" />
                      <Check size={16} data-icon="checked" />
                    </span>
                  )}
                  {item.description ? (
                    <span data-lines>
                      <ItemText>{item.label}</ItemText>
                      <span data-description>{item.description}</span>
                    </span>
                  ) : (
                    <ItemText>{item.label}</ItemText>
                  )}
                  {item.note && <span data-note>{item.note}</span>}
                </Item>
              ));
              return group === '' ? (
                options
              ) : (
                <ItemGroup key={group}>
                  <ItemGroupLabel>{group}</ItemGroupLabel>
                  {options}
                </ItemGroup>
              );
            })}
          </Content>
        </Positioner>
      </Portal>
    </Root>
  );
};

export { createListCollection };
export type {
  SelectProps,
  SelectItem,
  SelectValueChangeDetails,
  SelectVariant,
};
