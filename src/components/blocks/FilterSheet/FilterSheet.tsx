'use client';

import { FadersHorizontal } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Modal } from '@/components/elements/modal';
import { underlineLabel } from '@/styles/interaction';

import type { ReactNode } from 'react';

type FilterSheetProps = {
  activeFilterCount: number;
  totalCount: number | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  footerAction?: ReactNode;
  children: ReactNode;
};

/** 狭い一覧で絞り込みを開き、現在の結果件数を見て一覧へ戻る。 */
export const FilterSheet = ({
  activeFilterCount,
  totalCount,
  open,
  onOpenChange,
  footerAction,
  children,
}: FilterSheetProps) => (
  <>
    <Button
      type="button"
      variant="subtle"
      status="secondary"
      size="sm"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => onOpenChange(true)}
      className="group"
      prefix={<FadersHorizontal aria-hidden />}
    >
      <span className={underlineLabel}>絞り込み</span>
      {activeFilterCount > 0 ? (
        <Badge size="sm" variant="muted">
          {activeFilterCount}
          <span className={styles.srOnly}>件適用中</span>
        </Badge>
      ) : null}
    </Button>
    <Modal
      open={open}
      onOpenChange={({ open }) => onOpenChange(open)}
      title="絞り込み"
      mobileSheet
      closeOnInteractOutside
      initialFocus="close"
      footer={
        <>
          {footerAction}
          <Button
            type="button"
            status="primary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            {isNil(totalCount) ? '一覧に戻る' : `${totalCount}件を表示`}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  </>
);
