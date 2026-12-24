'use client';

import { forwardRef, useCallback, useRef } from 'react';
import { ark } from '@ark-ui/react/factory';
import { isNil } from 'ramda';

import { styled } from '@/styled-system/jsx';
import { input, inputGroup } from '@/styled-system/recipes';

import type { ReactNode } from 'react';
import type { ComponentProps } from '@/styled-system/types';
import type { FieldFocusStyle, FieldSize } from '@/styles/recipes/input';

const StyledInput = styled(ark.input, input);
// prefix/suffix 使用時の内部 input。レシピを持たず、スタイル用 props だけ受け付ける
const InnerInput = styled(ark.input);

type StyledInputProps = ComponentProps<typeof StyledInput>;

type InputProps = Omit<
  StyledInputProps,
  'prefix' | 'suffix' | 'size' | 'focusStyle'
> & {
  /** 入力欄の左側に配置する要素（アイコン、テキスト等） */
  prefix?: ReactNode;
  /** 入力欄の右側に配置する要素（単位、ボタン等） */
  suffix?: ReactNode;
  /** 高さと角丸の段。既定は md。 */
  size?: FieldSize;
  /** リングに加えてフォーカス時に線と背景を変える場合は field。 */
  focusStyle?: FieldFocusStyle;
  /** 入力エラーを表示する。 */
  hasError?: boolean;
};

/**
 * テキスト入力コンポーネント
 *
 * UIデザインシステム準拠:
 * - ボーダーレス（影で階層表現）
 * - ホバー/フォーカス時の背景色変化
 * - フォーカスリングでアクセシビリティ確保
 *
 * React Hook Formの`register`と完全互換
 *
 * @example
 * <Input id="name" placeholder="名前を入力" {...register('name')} />
 *
 * @example
 * <Input prefix={<MagnifyingGlass />} placeholder="検索..." />
 *
 * @example
 * <Input suffix={<span>円</span>} type="number" placeholder="金額" />
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { prefix, suffix, size, focusStyle, hasError, className, ...inputProps },
    ref,
  ) => {
    const innerRef = useRef<HTMLInputElement | null>(null);
    // 外から渡された ref と、外枠クリックでフォーカスするための内部 ref の両方に入れる
    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const ariaInvalid = inputProps['aria-invalid'];
    const invalid = hasError || ariaInvalid === true || ariaInvalid === 'true';
    const invalidAttr = invalid ? '' : undefined;

    if (!prefix && !suffix) {
      return (
        <StyledInput
          size={size}
          focusStyle={focusStyle}
          className={className}
          {...inputProps}
          data-invalid={invalidAttr}
          ref={ref}
        />
      );
    }

    const group = inputGroup({ size, focusStyle });

    // prefix/suffix の余白やアイコンをクリックしても入力欄にフォーカスする（MUI InputBase と同じ方式）。
    // suffix 内のボタン等、操作できる要素のクリックはそのまま通す
    const handleWrapperMouseDown = (
      event: React.MouseEvent<HTMLDivElement>,
    ) => {
      const target = event.target as HTMLElement;
      const inputElement = innerRef.current;
      if (isNil(inputElement) || target === inputElement) return;
      if (target.closest('button, a, input, select, textarea, [role="button"]'))
        return;
      event.preventDefault();
      inputElement.focus();
    };

    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: マウスで当たる範囲を広げる補助。キーボードは入力欄自体にフォーカスできる
      <div
        className={group.root}
        onMouseDown={handleWrapperMouseDown}
        data-invalid={invalidAttr}
      >
        {prefix && <span className={group.addon}>{prefix}</span>}
        {/* 外枠が地・サイズ・フォーカス表示を持つ。 */}
        <InnerInput
          {...inputProps}
          ref={setRefs}
          className={className ? `${group.input} ${className}` : group.input}
        />
        {suffix && <span className={group.addon}>{suffix}</span>}
      </div>
    );
  },
);

Input.displayName = 'Input';

export type { InputProps };
