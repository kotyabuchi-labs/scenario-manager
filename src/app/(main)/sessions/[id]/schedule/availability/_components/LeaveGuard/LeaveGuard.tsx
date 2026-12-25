'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { findTraverseDelta, getNavigation } from './navigationApi';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { LEAVE_REQUEST, LeaveRequest } from '@/lib/leaveGuard';

import type { Route } from 'next';

type LeaveGuardProps = {
  /** 保存していない変更があるか。ある間だけ、離れる前に確かめる */
  isDirty: boolean;
};

/** 止めた移動。確認のあとで leave を呼ぶと離れる。 */
type PendingLeave = { leave: () => void };

/** 同じタブのまま、アプリの別の画面へ移るクリックなら、その行き先を返す。 */
const findLeavingHref = (event: MouseEvent): Route | null => {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  ) {
    return null;
  }
  const anchor = event.target.closest('a');
  if (
    isNil(anchor) ||
    !anchor.href ||
    anchor.hasAttribute('download') ||
    (anchor.target && anchor.target !== '_self') ||
    // 別のサイトへ移るときは beforeunload で確かめる
    anchor.origin !== window.location.origin ||
    (anchor.pathname === window.location.pathname &&
      anchor.search === window.location.search)
  ) {
    return null;
  }
  return `${anchor.pathname}${anchor.search}${anchor.hash}` as Route;
};

/** 保存していない変更があるまま画面を離れようとしたときに、離れてよいかを確かめる。 */
export const LeaveGuard = ({ isDirty }: LeaveGuardProps) => {
  const router = useRouter();
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const isGuarding = isDirty && !isLeaving;

  useEffect(() => {
    if (!isGuarding) return;

    const listeners = new AbortController();
    const { signal } = listeners;

    document.addEventListener(
      LEAVE_REQUEST,
      (event) => {
        if (!(event instanceof LeaveRequest)) return;
        event.preventDefault();
        setPendingLeave({ leave: event.leave });
      },
      { signal },
    );

    // Link は、既定の動作が止められたクリックでは移動しない。React のクリック処理より先に document で止める
    document.addEventListener(
      'click',
      (event) => {
        const href = findLeavingHref(event);
        if (isNil(href)) return;
        event.preventDefault();
        // メニューの中のリンクは、押すとメニューも閉じる。同時に開いた確認は一緒に閉じられるので、後から開く
        setTimeout(() => setPendingLeave({ leave: () => router.push(href) }));
      },
      { capture: true, signal },
    );

    getNavigation()?.addEventListener(
      'navigate',
      (event) => {
        const historyDelta = findTraverseDelta(event);
        if (isNil(historyDelta) || !event.cancelable) return;
        event.preventDefault();
        setPendingLeave({ leave: () => window.history.go(historyDelta) });
      },
      { signal },
    );

    // タブを閉じる・再読み込み・別のサイトへの移動。文言はブラウザーが決める
    window.addEventListener('beforeunload', (event) => event.preventDefault(), {
      signal,
    });

    return () => listeners.abort();
  }, [isGuarding, router]);

  // 見張りを外し終えてから移る（外す前に戻ると、もう一度止めてしまう）
  useEffect(() => {
    if (isLeaving && !isNil(pendingLeave)) queueMicrotask(pendingLeave.leave);
  }, [isLeaving, pendingLeave]);

  return (
    <ConfirmDialog
      tone="negative"
      open={!isNil(pendingLeave) && !isLeaving}
      onOpenChange={({ open }) => {
        if (!open) setPendingLeave(null);
      }}
      title="保存していない変更があります"
      description="このまま移動すると、変更は失われます。"
      confirmLabel="変更を捨てて移動"
      onConfirm={() => setIsLeaving(true)}
    />
  );
};

export type { LeaveGuardProps };
