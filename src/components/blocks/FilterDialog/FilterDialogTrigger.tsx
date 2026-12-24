'use client';

import { Dialog } from '@ark-ui/react/dialog';
import { FadersHorizontal } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { underlineLabel } from '@/styles/interaction';

import type { Ref } from 'react';

type FilterDialogTriggerProps = {
  activeFilterCount: number;
  ref?: Ref<HTMLButtonElement>;
};

/** FilterDialog を開くボタン。適用中の条件の数を添える。 */
export const FilterDialogTrigger = ({
  activeFilterCount,
  ref,
}: FilterDialogTriggerProps) => (
  <Dialog.Trigger asChild>
    <Button
      ref={ref}
      size="sm"
      variant="subtle"
      status="secondary"
      className="group"
    >
      <FadersHorizontal size={14} aria-hidden="true" />
      <span className={underlineLabel}>絞り込み</span>
      {activeFilterCount > 0 && (
        <Badge size="sm" variant="muted">
          {activeFilterCount}
          <span className={styles.srOnly}>件適用中</span>
        </Badge>
      )}
    </Button>
  </Dialog.Trigger>
);
