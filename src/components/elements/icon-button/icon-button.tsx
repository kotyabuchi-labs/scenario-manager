import { forwardRef } from 'react';
import { ark } from '@ark-ui/react/factory';

import { Spinner } from '../spinner/spinner';
import { iconButtonClassName } from './styles';

import { styled } from '@/styled-system/jsx';
import { button } from '@/styled-system/recipes';

import type { ComponentProps } from '@/styled-system/types';

type IconButtonProps = {
  loading?: boolean;
  loadingText?: string;
} & ComponentProps<typeof StyledIconButton>;

const StyledIconButton = styled(ark.button, button);

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (props, ref) => {
    const {
      loading,
      loadingText,
      children,
      className,
      'aria-label': ariaLabel,
      ...rest
    } = props;

    return (
      <StyledIconButton
        {...rest}
        className={iconButtonClassName(className)}
        disabled={loading || rest.disabled}
        aria-label={loading ? loadingText || 'Loading...' : ariaLabel}
        ref={ref}
      >
        {loading ? <Spinner size="sm" /> : children}
      </StyledIconButton>
    );
  },
);
IconButton.displayName = 'IconButton';
