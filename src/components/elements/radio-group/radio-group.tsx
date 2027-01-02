'use client';

import { useId } from 'react';
import {
  RadioGroup as ArkRadioGroup,
  type RadioGroupRootProps,
  type RadioGroupValueChangeDetails,
} from '@ark-ui/react/radio-group';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { underlineLabel } from '@/styles/interaction';

import type { ComponentProps, ReactNode } from 'react';

type RadioGroupItem = {
  label: string;
  value: string;
  description?: string;
  disabled?: boolean;
  /**
   * 選ぼうとしたときに先に呼ぶ。event.preventDefault() すると選択を取り消し、
   * 値も本物のラジオの checked も変えない（ログインを促すなど、条件付きで選ばせない項目に使う）
   */
  onClickCapture?: ComponentProps<typeof ArkRadioGroup.Item>['onClickCapture'];
  /**
   * 行の右端に出す件数（list で使う）。見た目は数だけ、読み上げは「{value}{unit}」
   */
  count?: { value: number; unit: string };
  /** 名前の前に置く装飾（list・segment で使う）。 */
  leadingVisual?: ReactNode;
  /** 名前の前に置く頭文字（縦並びの option で使う）。画像の無いサーバーなどの目印 */
  initial?: string;
};

type RadioGroupVariant = 'chip' | 'list' | 'card' | 'segment' | 'option';

type RadioGroupProps = {
  /** 選択肢リスト */
  items: readonly RadioGroupItem[];
  /** 選択中の値。null なら、まだ選んでいない */
  value?: string | null;
  /** 値変更時のコールバック */
  onValueChange?: (details: RadioGroupValueChangeDetails) => void;
  /** 無効状態 */
  disabled?: boolean;
  /** 入力要素の名前 */
  name?: string;
  /** デフォルト値 */
  defaultValue?: string;
  /** 横方向に配置 */
  orientation?: 'horizontal' | 'vertical';
  /**
   * 見た目。chip: チップ（既定） / list: 縦並びの一覧 / card: 説明つきの選択カード /
   * segment: 1つの帯の中の切り替え / option: 1つずつ離れたボタン形の選択肢
   * @default 'chip'
   */
  variant?: RadioGroupVariant;
  /**
   * 横に並べた option・segment の幅。equal: 同じ幅に分けて端まで並べる / hug: 文字の幅に合わせる。
   * 既定は option が equal、segment が hug
   */
  itemWidth?: 'equal' | 'hug';
  /**
   * segment の項目の高さ
   * @default 'sm'
   */
  size?: 'sm' | 'md';
} & Omit<RadioGroupRootProps, 'value' | 'onValueChange'>;

/**
 * ラジオグループコンポーネント
 *
 * Ark UI RadioGroupをベースにしたラジオグループ。見た目は variant で切り替える
 *
 * @example
 * const items = [
 *   { label: '公開', value: 'public' },
 *   { label: '非公開', value: 'private' },
 * ];
 *
 * <RadioGroup
 *   items={items}
 *   value={value}
 *   onValueChange={(details) => setValue(details.value)}
 *   name="visibility"
 * />
 */
export const RadioGroup = ({
  items,
  value,
  onValueChange,
  disabled,
  name,
  defaultValue,
  orientation = 'horizontal',
  variant = 'chip',
  itemWidth = variant === 'segment' ? 'hug' : 'equal',
  size = 'sm',
  ...rest
}: RadioGroupProps) => {
  const isList = variant === 'list';
  const isPlain = variant !== 'list' && variant !== 'segment';
  const descriptionId = useId();
  return (
    <ArkRadioGroup.Root
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      name={name}
      defaultValue={defaultValue}
      orientation={orientation}
      className={styles.radioGroup_root}
      {...rest}
    >
      <div
        className={`${styles.radioGroup_items({ variant, orientation, itemWidth, size })} ${isList ? host : ''}`}
      >
        {isList && <SelectionIndicator />}
        {items.map((item) => (
          <ArkRadioGroup.Item
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            onClickCapture={item.onClickCapture}
            // list は行のホバーで名前に下線を出す（group）
            className={`${styles.radioGroup_item({ variant, orientation, size, hasInitial: !isNil(item.initial) })}${isList ? ' group' : ''}`}
          >
            <ArkRadioGroup.ItemControl
              className={styles.radioGroup_itemControl({ variant })}
            />
            {!isPlain && !isNil(item.leadingVisual) && (
              <span aria-hidden="true">{item.leadingVisual}</span>
            )}
            {!isNil(item.initial) && (
              <span aria-hidden="true" className={styles.radioGroup_initial}>
                {item.initial}
              </span>
            )}
            <ArkRadioGroup.ItemText
              className={styles.radioGroup_itemText({ variant })}
            >
              {isList ? (
                <span className={underlineLabel}>{item.label}</span>
              ) : (
                item.label
              )}
              {!isNil(item.count) && (
                <span className={styles.radioGroup_srOnly}>
                  {` ${item.count.value}${item.count.unit}`}
                </span>
              )}
            </ArkRadioGroup.ItemText>
            {!isNil(item.count) && (
              <Badge
                size="sm"
                variant="muted"
                className={styles.radioGroup_count}
                aria-hidden="true"
              >
                {item.count.value}
              </Badge>
            )}
            {!isNil(item.description) && (
              <span
                className={styles.radioGroup_description}
                id={`${descriptionId}-${item.value}`}
              >
                {item.description}
              </span>
            )}
            <ArkRadioGroup.ItemHiddenInput
              aria-label={isNil(item.description) ? undefined : item.label}
              aria-describedby={
                isNil(item.description)
                  ? undefined
                  : `${descriptionId}-${item.value}`
              }
            />
          </ArkRadioGroup.Item>
        ))}
      </div>
    </ArkRadioGroup.Root>
  );
};

export type {
  RadioGroupProps,
  RadioGroupItem,
  RadioGroupValueChangeDetails,
  RadioGroupVariant,
};
