'use client';

import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Check } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { useTwoPaneDetailScroller } from '@/components/blocks/TwoPaneLayout';
import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { underlineLabel } from '@/styles/interaction';

export type TocSection = {
  /** 対応するセクション要素の id（アンカー先） */
  id: string;
  label: string;
};

export type SectionTocProps = {
  /** 表示するセクション（存在するものだけ渡す） */
  sections: TocSection[];
  /** 並び @default 'vertical' */
  orientation?: 'vertical' | 'horizontal';
  appearance?: 'default' | 'surfaceLinks' | 'rows' | 'progress';
  /** 目次の見出しを参照する場合に指定 */
  ariaLabelledBy?: string;
  /** 詳細ペインの外でスクロール領域を指定する場合に渡す。 */
  scrollViewportRef?: RefObject<HTMLDivElement | null>;
  /** progress の行の、必須の印と完了の状態。印の無い行は、書かなくてもよい区分を表す。 */
  details?: Partial<
    Record<string, { isRequired?: boolean; isComplete?: boolean }>
  >;
  /**
   * 現在地を外部制御する場合に指定。未指定なら IntersectionObserver で自動追従。
   */
  activeId?: string;
};

/**
 * SectionToc - 目次（アンカースクロール）
 *
 * **タブではない**: 全セクションは常時ページに存在し、ここはアンカーへスクロール
 * するリンク集（`<nav>` + `<a href="#id">` + `aria-current="location"`）。
 * 未指定時は IntersectionObserver で現在表示中のセクションを自動ハイライト。
 */
export const SectionToc = ({
  sections,
  orientation = 'vertical',
  appearance = 'default',
  ariaLabelledBy,
  scrollViewportRef,
  details,
  activeId,
}: SectionTocProps) => {
  const [autoActive, setAutoActive] = useState<string | undefined>(
    sections[0]?.id,
  );
  const active = activeId ?? autoActive;
  // 目次で選んだ区画。短い区画では後ろの区画も上側の帯に入るので、
  // 利用者が自分でスクロールするまでは帯の判定で上書きしない。
  const selectedIdRef = useRef<string | undefined>(undefined);
  const isProgress = appearance === 'progress';
  const hasRows = appearance === 'rows' || isProgress;
  const detailScrollerRef = useTwoPaneDetailScroller();
  const scrollerRef = scrollViewportRef ?? detailScrollerRef;
  const getScrollRoot = useCallback(() => {
    const viewport = scrollerRef?.current;
    if (isNil(viewport)) return null;

    const { overflowY } = getComputedStyle(viewport);
    return overflowY === 'auto' || overflowY === 'scroll' ? viewport : null;
  }, [scrollerRef]);

  useEffect(() => {
    // 制御モード / セクションなし / IO 非対応環境では何もしない
    if (!isNil(activeId)) return;
    if (sections.length === 0) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => !isNil(el));
    if (elements.length === 0) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | null = null;
    let removeScrollListener: (() => void) | undefined;
    let observedHeight: number | undefined;
    const updateObserver = () => {
      const root = getScrollRoot();
      const height =
        root?.clientHeight ?? document.documentElement.clientHeight;
      if (observer?.root === root && observedHeight === height) return;

      // rootMargin の % は横幅基準なので、表示領域の上側 30% を高さから求める。
      const bottomMargin = Math.round(height * -0.7);

      observer?.disconnect();
      removeScrollListener?.();
      clearTimeout(timer);
      const visible = new Set<Element>();
      // 短い区画では、先頭にいても後ろの区画が上側の帯に入り、末尾まで動かしても最後の区画が
      // 帯に届かないことがある。両端では帯を見ずに、最初と最後の区画を現在地にする。
      const getEdgeSection = () => {
        if (isNil(root)) return undefined;
        if (root.scrollTop <= 1) return elements.at(0);
        const maxScrollTop = root.scrollHeight - root.clientHeight;
        return maxScrollTop - root.scrollTop <= 1 ? elements.at(-1) : undefined;
      };
      let edgeSection = getEdgeSection();
      const updateActive = () => {
        const next = (
          edgeSection ?? elements.findLast((element) => visible.has(element))
        )?.id;
        clearTimeout(timer);
        if (isNil(next) || !isNil(selectedIdRef.current)) return;
        timer = setTimeout(() => {
          if (isNil(selectedIdRef.current)) setAutoActive(next);
        }, 140);
      };
      const handleScroll = () => {
        const nextEdge = getEdgeSection();
        if (edgeSection === nextEdge) return;
        edgeSection = nextEdge;
        updateActive();
      };
      root?.addEventListener('scroll', handleScroll, { passive: true });
      removeScrollListener = () =>
        root?.removeEventListener('scroll', handleScroll);

      const nextObserver = new IntersectionObserver(
        (entries) => {
          if (observer !== nextObserver) return;
          for (const { isIntersecting, target } of entries) {
            if (isIntersecting) visible.add(target);
            else visible.delete(target);
          }

          // 通過するだけの区画は停止後まで切り替えない。
          edgeSection = getEdgeSection();
          updateActive();
        },
        {
          root,
          rootMargin: `0px 0px ${bottomMargin}px 0px`,
          threshold: [0, 1],
        },
      );
      observer = nextObserver;
      observedHeight = height;
      for (const el of elements) nextObserver.observe(el);
    };

    updateObserver();
    // コンテナクエリでスクロール領域が変わるため、viewport のサイズ変化を監視する。
    const viewport = scrollerRef?.current;
    let resizeObserver: ResizeObserver | undefined;
    if (!isNil(viewport) && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateObserver);
      resizeObserver.observe(viewport);
    }
    window.addEventListener('resize', updateObserver);
    // 利用者自身のスクロール操作で、目次で選んだ区画の固定を外す。
    const releaseSelection = () => {
      selectedIdRef.current = undefined;
    };
    const userScrollEvents = ['wheel', 'touchmove', 'keydown'] as const;
    for (const type of userScrollEvents) {
      window.addEventListener(type, releaseSelection, {
        capture: true,
        passive: true,
      });
    }

    return () => {
      window.removeEventListener('resize', updateObserver);
      for (const type of userScrollEvents) {
        window.removeEventListener(type, releaseSelection, { capture: true });
      }
      resizeObserver?.disconnect();
      observer?.disconnect();
      removeScrollListener?.();
      observer = null;
      clearTimeout(timer);
    };
  }, [sections, activeId, getScrollRoot, scrollerRef]);

  if (sections.length === 0) return null;

  const handleClick = (e: React.MouseEvent, id: string) => {
    const el = document.getElementById(id);
    if (isNil(el)) return;

    e.preventDefault();
    if (isNil(activeId)) {
      selectedIdRef.current = id;
      setAutoActive(id);
    }
    if (el.getAttribute('tabindex') === '-1') {
      el.focus({ preventScroll: true });
    }
    const behavior = 'smooth';
    const root = getScrollRoot();
    if (isNil(root)) {
      el.scrollIntoView({ behavior, block: 'start' });
      return;
    }

    // 詳細では scrollIntoView と同じようにセクションのスクロール余白を保つ。
    const marginTop =
      Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    root.scrollTo({
      top:
        root.scrollTop +
        el.getBoundingClientRect().top -
        root.getBoundingClientRect().top -
        marginTop,
      behavior,
    });
  };

  return (
    <nav
      aria-label={isNil(ariaLabelledBy) ? '目次' : undefined}
      aria-labelledby={ariaLabelledBy}
      className={
        appearance === 'surfaceLinks'
          ? styles.surfaceNav
          : `${styles.nav({ orientation: hasRows ? 'vertical' : orientation })} ${hasRows ? host : ''}`
      }
    >
      {hasRows && <SelectionIndicator />}
      {sections.map((section) => {
        const isActive = section.id === active;
        const detail = isProgress ? details?.[section.id] : undefined;
        const isComplete = detail?.isComplete ?? false;
        return (
          <a
            key={section.id}
            href={`#${section.id}`}
            aria-current={isActive ? 'location' : undefined}
            className={
              appearance === 'surfaceLinks'
                ? styles.surfaceItem({ active: isActive })
                : hasRows
                  ? styles.rowItem({ progress: isProgress })
                  : styles.itemClassName({ orientation, active: isActive })
            }
            onClick={(e) => handleClick(e, section.id)}
          >
            {isProgress ? (
              <span
                className={styles.rowCheck}
                data-complete={isComplete}
                aria-hidden={isComplete ? undefined : true}
              >
                {isComplete ? (
                  <>
                    <Check weight="bold" size={14} aria-hidden="true" />
                    <span className={styles.rowCheckLabel}>完了</span>
                  </>
                ) : null}
              </span>
            ) : null}
            {appearance === 'surfaceLinks' ? (
              section.label
            ) : (
              <span
                className={isActive ? styles.itemLabelActive : underlineLabel}
              >
                {section.label}
              </span>
            )}
            {detail?.isRequired ? (
              <span className={styles.rowRequired}>必須</span>
            ) : null}
          </a>
        );
      })}
    </nav>
  );
};
