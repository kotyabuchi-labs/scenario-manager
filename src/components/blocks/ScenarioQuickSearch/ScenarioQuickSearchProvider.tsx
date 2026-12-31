'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { hasOpenDialog, isQuickSearchShortcut } from './quickSearchShortcut';
import { ScenarioQuickSearch } from './ScenarioQuickSearch';
import { ScenarioQuickSearchContext } from './scenarioQuickSearchContext';

import { Modal } from '@/components/elements/modal';
import { canLeave } from '@/lib/leaveGuard';

import type { Route } from 'next';
import type { PropsWithChildren } from 'react';
import type { OpenScenarioQuickSearch } from './scenarioQuickSearchContext';

/** シナリオのクイック検索のダイアログを1つ置き、メニューとキー操作のどちらからも開けるようにする。 */
export const ScenarioQuickSearchProvider = ({
  children,
}: PropsWithChildren) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const returnFocusRef =
    useRef<Parameters<OpenScenarioQuickSearch>[0]>(undefined);

  const open = useCallback<OpenScenarioQuickSearch>((ref) => {
    returnFocusRef.current = ref;
    setIsOpen(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isQuickSearchShortcut(event)) return;
      event.preventDefault();
      if (!hasOpenDialog()) open();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const handleOpen = (href: Route) => {
    const leave = () => router.push(href);
    setIsOpen(false);
    // 離れる前の確認を同時に開くと、このダイアログと一緒に閉じられるので、閉じたあとで移る
    setTimeout(() => {
      if (canLeave(leave)) leave();
    });
  };

  return (
    <ScenarioQuickSearchContext value={open}>
      {children}
      <Modal
        open={isOpen}
        onOpenChange={(details) => setIsOpen(details.open)}
        title="シナリオを検索"
        placement="top"
        closeOnInteractOutside
        finalFocus={() => returnFocusRef.current?.current ?? null}
      >
        <ScenarioQuickSearch onOpen={handleOpen} />
      </Modal>
    </ScenarioQuickSearchContext>
  );
};
