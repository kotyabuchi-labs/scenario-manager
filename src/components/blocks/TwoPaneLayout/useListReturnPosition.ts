'use client';

import { useEffect, useEffectEvent } from 'react';
import { atom, useStore } from 'jotai';
import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import type { MouseEvent, RefObject } from 'react';

type ListReturnPosition = {
  listUrl: string;
  targetPath: string;
  /** 同じ詳細を開くリンクが一覧に複数あるときに識別する。 */
  targetSource?: string | undefined;
  scrollTop: number;
};

type ListReturnPositionOptions = {
  listRef: RefObject<HTMLElement | null>;
  isListRoute: boolean;
  isDetailHref: (pathname: string) => boolean;
  getScroller: () => HTMLElement | Window;
  /** リンクが一覧の復帰 URL を明示している場合に使う。 */
  getListUrl?: (link: HTMLAnchorElement) => string;
};

export const listReturnPositionAtom = atom<ListReturnPosition | null>(null);
const WAIT_FOR_LINK_MS = 2000;

const listUrlKey = (url: URL) => {
  url.searchParams.sort();
  return `${url.pathname}${url.search}`;
};

const scrollTargetIntoView = (
  target: HTMLAnchorElement,
  scroller: HTMLElement | Window,
) => {
  const bounds = target.getBoundingClientRect();
  let top = 0;
  let bottom = window.innerHeight;
  if (scroller instanceof HTMLElement) {
    const paneTop = scroller.getBoundingClientRect().top + scroller.clientTop;
    top = Math.max(top, paneTop);
    bottom = Math.min(bottom, paneTop + scroller.clientHeight);
  }
  if (bounds.height > 0 && (bounds.bottom <= top || bounds.top >= bottom)) {
    target.scrollIntoView({ block: 'nearest' });
  }
};

/** 一覧のクリックを受け取り、同じ一覧へ戻ったときに位置とフォーカスを復元する。 */
export const useListReturnPosition = ({
  listRef,
  isListRoute,
  isDetailHref,
  getScroller,
  getListUrl,
}: ListReturnPositionOptions) => {
  const pathname = usePathname();
  const store = useStore();
  const getRestoreScroller = useEffectEvent(getScroller);

  useEffect(() => {
    if (!isListRoute) return;
    const current = new URL(window.location.href);
    if (current.pathname !== pathname) return;
    const position = store.get(listReturnPositionAtom);
    if (isNil(position)) return;
    if (listUrlKey(current) !== position.listUrl) {
      store.set(listReturnPositionAtom, null);
      return;
    }

    let frame = 0;
    const startedAt = performance.now();
    const cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancel);
    };
    const cancel = () => {
      if (store.get(listReturnPositionAtom) === position) {
        store.set(listReturnPositionAtom, null);
      }
      cleanup();
    };
    const restore = () => {
      if (store.get(listReturnPositionAtom) !== position) {
        cleanup();
        return;
      }
      if (listUrlKey(new URL(window.location.href)) !== position.listUrl) {
        cancel();
        return;
      }
      const pane = listRef.current;
      if (isNil(pane)) {
        cleanup();
        return;
      }
      const target = Array.from(
        pane.querySelectorAll<HTMLAnchorElement>('a[href]'),
      ).find(
        (link) =>
          link.origin === window.location.origin &&
          link.pathname === position.targetPath &&
          link.dataset.listReturnSource === position.targetSource,
      );
      // 追加取得されたカードが再描画されるまで待つ。
      if (isNil(target) && performance.now() - startedAt < WAIT_FOR_LINK_MS) {
        frame = requestAnimationFrame(restore);
        return;
      }

      const scroller = getRestoreScroller();
      if (scroller instanceof HTMLElement) {
        scroller.scrollTop = position.scrollTop;
      } else {
        // html の scroll-behavior: smooth に従うと、動き終わる前の位置でリンクが画面外と判定され、
        // 画面の端に寄せ直してしまう。
        scroller.scrollTo({ top: position.scrollTop, behavior: 'instant' });
      }
      (target ?? pane).focus({ preventScroll: true });
      if (!isNil(target)) scrollTargetIntoView(target, scroller);
      cancel();
    };

    window.addEventListener('pointerdown', cancel, { once: true });
    window.addEventListener('keydown', cancel, { once: true });
    frame = requestAnimationFrame(restore);
    return cleanup;
  }, [isListRoute, listRef, pathname, store]);

  return (event: MouseEvent<HTMLElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    ) {
      return;
    }
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (
      isNil(link) ||
      link.target ||
      link.origin !== window.location.origin ||
      !isDetailHref(link.pathname)
    ) {
      return;
    }

    if (!isListRoute) {
      const position = store.get(listReturnPositionAtom);
      if (!isNil(position)) {
        store.set(listReturnPositionAtom, {
          ...position,
          targetPath: link.pathname,
          targetSource: link.dataset.listReturnSource,
        });
      }
      return;
    }

    const current = new URL(
      getListUrl?.(link) ?? window.location.href,
      window.location.origin,
    );
    if (
      current.origin !== window.location.origin ||
      current.pathname !== window.location.pathname
    ) {
      return;
    }
    const scroller = getScroller();
    const targetSource = link.dataset.listReturnSource;
    store.set(listReturnPositionAtom, {
      listUrl: listUrlKey(current),
      targetPath: link.pathname,
      ...(targetSource ? { targetSource } : {}),
      scrollTop:
        scroller instanceof HTMLElement ? scroller.scrollTop : scroller.scrollY,
    });
  };
};
