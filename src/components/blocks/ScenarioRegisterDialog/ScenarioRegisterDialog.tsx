'use client';

import { useState } from 'react';
import { ArrowRight, Link, PencilLine } from '@phosphor-icons/react/ssr';
import NextLink from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Modal } from '@/components/elements/modal';

import type { ComponentProps, PropsWithChildren } from 'react';

type ScenarioRegisterDialogProps = PropsWithChildren<
  Partial<Pick<ComponentProps<typeof Modal>, 'open' | 'onOpenChange'>>
>;

export const ScenarioRegisterDialog = ({
  children,
  open,
  onOpenChange,
}: ScenarioRegisterDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleOpenChange: ComponentProps<typeof Modal>['onOpenChange'] = (
    details,
  ) => {
    if (isNil(open)) setIsOpen(details.open);
    onOpenChange?.(details);
  };
  const handleNavigate = () => handleOpenChange({ open: false });

  return (
    <Modal
      open={open ?? isOpen}
      onOpenChange={handleOpenChange}
      trigger={children}
      title="シナリオを登録"
      size="sm"
      initialFocus="close"
      closeOnInteractOutside
    >
      <nav className={styles.nav} aria-label="登録方法">
        <NextLink
          href="/scenarios/new"
          className={styles.navItem}
          onNavigate={handleNavigate}
        >
          <PencilLine size={20} className={styles.navIcon} aria-hidden />
          <span>手動で入力</span>
          <ArrowRight size={16} className={styles.navArrow} aria-hidden />
        </NextLink>
        <NextLink
          href="/scenarios/import"
          className={styles.navItem}
          onNavigate={handleNavigate}
        >
          <Link size={20} className={styles.navIcon} aria-hidden />
          <span>URLから読み込む</span>
          <ArrowRight size={16} className={styles.navArrow} aria-hidden />
        </NextLink>
      </nav>
    </Modal>
  );
};
