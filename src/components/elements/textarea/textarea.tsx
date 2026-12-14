import { forwardRef } from 'react';
import { ark } from '@ark-ui/react/factory';

import { styled } from '@/styled-system/jsx';
import { textarea } from '@/styled-system/recipes';

import type { ComponentProps } from '@/styled-system/types';
import type { FieldFocusStyle } from '@/styles/recipes/input';

const StyledTextarea = styled(ark.textarea, textarea);

type StyledTextareaProps = ComponentProps<typeof StyledTextarea>;

type TextareaProps = Omit<StyledTextareaProps, 'focusStyle'> & {
  /** リングに加えてフォーカス時に線と背景を変える場合は field。 */
  focusStyle?: FieldFocusStyle;
};

/**
 * テキストエリアコンポーネント
 *
 * UIデザインシステム準拠:
 * - ボーダーレス（影で階層表現）
 * - ホバー/フォーカス時の背景色変化
 * - フォーカスリングでアクセシビリティ確保
 * - 垂直方向のリサイズ可能
 *
 * React Hook Formの`register`と完全互換
 *
 * @example
 * <Textarea id="description" placeholder="説明を入力" {...register('description')} />
 *
 * @example
 * <Textarea size="lg" rows={10} {...register('content')} />
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (props, ref) => {
    return <StyledTextarea {...props} ref={ref} />;
  },
);

Textarea.displayName = 'Textarea';

export type { TextareaProps };
