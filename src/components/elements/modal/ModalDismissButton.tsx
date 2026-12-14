import { Button } from '@/components/elements/button/button';

import type { ComponentProps } from 'react';

type ModalDismissButtonProps = Pick<
  ComponentProps<typeof Button>,
  'onClick' | 'disabled' | 'ref'
> & {
  children: ComponentProps<typeof Button>['children'];
};

export const ModalDismissButton = ({
  children,
  onClick,
  disabled,
  ref,
}: ModalDismissButtonProps) => (
  <Button
    ref={ref}
    type="button"
    variant="subtle"
    status="secondary"
    size="md"
    onClick={onClick}
    disabled={disabled}
  >
    {children}
  </Button>
);
