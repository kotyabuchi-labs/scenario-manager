import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { X } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { IconButton } from '@/components/elements/icon-button/icon-button';

type ModalCloseButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'className' | 'style' | 'type'
>;

export const ModalCloseButton = forwardRef<
  HTMLButtonElement,
  ModalCloseButtonProps
>((props, ref) => (
  <IconButton
    asChild
    ref={ref}
    variant="ghost"
    status="secondary"
    size="sm"
    className={styles.closeButton}
  >
    <button
      {...props}
      type="button"
      aria-label={props['aria-label'] ?? '閉じる'}
    >
      <X size={16} aria-hidden />
    </button>
  </IconButton>
));

ModalCloseButton.displayName = 'ModalCloseButton';
