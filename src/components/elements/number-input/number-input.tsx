'use client';

import { useCallback, useEffect, useRef } from 'react';
import {
  NumberInput as ArkNumberInput,
  type NumberInputRootProps,
  type NumberInputValueChangeDetails,
  useNumberInputContext,
} from '@ark-ui/react/number-input';
import { CaretDown, CaretUp, Minus, Plus } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { IconButton } from '@/components/elements/icon-button/icon-button';
import { numberInput } from '@/styled-system/recipes';

import type { FieldFocusStyle, FieldSize } from '@/styles/recipes/input';

const stepperTranslations = {
  decrementLabel: '値を減らす',
  incrementLabel: '値を増やす',
} satisfies NumberInputRootProps['translations'];

/**
 * ホイールスクロールで増減可能なコントロール部分
 */
const NumberInputControl = () => {
  const context = useNumberInputContext();
  const controlRef = useRef<HTMLDivElement | null>(null);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY < 0) {
        context.increment();
      } else if (e.deltaY > 0) {
        context.decrement();
      }
    },
    [context],
  );

  useEffect(() => {
    const node = controlRef.current;
    if (!node) return;
    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', handleWheel);
    };
  }, [handleWheel]);

  return (
    <ArkNumberInput.Control
      ref={controlRef}
      className={styles.numberInput_control}
    >
      <ArkNumberInput.IncrementTrigger className={styles.numberInput_button}>
        <CaretUp size={14} />
      </ArkNumberInput.IncrementTrigger>
      <ArkNumberInput.DecrementTrigger className={styles.numberInput_button}>
        <CaretDown size={14} />
      </ArkNumberInput.DecrementTrigger>
    </ArkNumberInput.Control>
  );
};

type NumberInputProps = {
  /** 現在の値（文字列形式推奨） */
  value?: string;
  /** 値変更時のコールバック */
  onValueChange?: (details: NumberInputValueChangeDetails) => void;
  /** 最小値 */
  min?: number;
  /** 最大値 */
  max?: number;
  /** ステップ値 */
  step?: number;
  /** ラベル */
  label?: string;
  /** プレースホルダー */
  placeholder?: string;
  /** 無効状態 */
  disabled?: boolean;
  /** 縦に並ぶ増減ボタン、または左右の ± ボタン */
  layout?: 'stacked' | 'stepper';
  /** 高さと角丸の段。既定は md。 */
  size?: FieldSize;
  /** リングに加えてフォーカス時に線と背景を変える場合は field。 */
  focusStyle?: FieldFocusStyle;
  /** 入力要素のアクセシブル名（可視ラベルが無い場合に指定） */
  'aria-label'?: string;
  /** 入力要素に結び付ける説明やエラーの id */
  'aria-describedby'?: string | undefined;
} & Omit<NumberInputRootProps, 'value' | 'onValueChange'>;

/**
 * 数値入力コンポーネント
 *
 * Ark UI NumberInputをベースに、プロジェクトのデザインシステムに合わせてスタイリング
 *
 * @example
 * <NumberInput
 *   value={value}
 *   onValueChange={(details) => setValue(details.value)}
 *   min={1}
 *   max={20}
 *   placeholder="人数"
 * />
 */
export const NumberInput = ({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  label,
  placeholder,
  disabled,
  layout = 'stacked',
  size,
  focusStyle,
  translations,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: NumberInputProps) => {
  const isStepper = layout === 'stepper';
  const classes = numberInput({ size, focusStyle });
  const input = (
    <ArkNumberInput.Input
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      placeholder={placeholder}
      className={isStepper ? classes.stepperInput : classes.input}
    />
  );

  return (
    <ArkNumberInput.Root
      value={value}
      onValueChange={onValueChange}
      min={min}
      max={max}
      step={step}
      {...(isStepper ? { allowOverflow: false } : {})}
      disabled={disabled}
      translations={
        isStepper ? { ...stepperTranslations, ...translations } : translations
      }
      className={styles.numberInput_root}
      {...rest}
    >
      {!isNil(label) && (
        <ArkNumberInput.Label className={styles.numberInput_label}>
          {label}
        </ArkNumberInput.Label>
      )}
      {isStepper ? (
        <ArkNumberInput.Control className={styles.numberInput_stepper}>
          <ArkNumberInput.DecrementTrigger asChild>
            <IconButton size="xs" variant="subtle" status="secondary">
              <Minus aria-hidden="true" />
            </IconButton>
          </ArkNumberInput.DecrementTrigger>
          {input}
          <ArkNumberInput.IncrementTrigger asChild>
            <IconButton size="xs" variant="subtle" status="secondary">
              <Plus aria-hidden="true" />
            </IconButton>
          </ArkNumberInput.IncrementTrigger>
        </ArkNumberInput.Control>
      ) : (
        <div className={classes.wrapper}>
          {input}
          <NumberInputControl />
        </div>
      )}
    </ArkNumberInput.Root>
  );
};

export type { NumberInputProps, NumberInputValueChangeDetails };
