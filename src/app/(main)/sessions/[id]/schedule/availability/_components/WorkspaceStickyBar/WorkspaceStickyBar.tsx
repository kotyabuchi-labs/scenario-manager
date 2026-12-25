import { WarningCircle } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

import type { Route } from 'next';
import type { ReactNode, Ref } from 'react';

type WorkspaceStickyBarProps = {
  summary: ReactNode;
  primaryActionLabel: string;
  onPrimaryAction?: (() => void) | undefined;
  primaryActionRef?: Ref<HTMLButtonElement> | undefined;
  primaryDisabled?: boolean | undefined;
  cancelHref?: Route<string> | undefined;
  statusText?: string | undefined;
  errorText?: string | undefined;
  sidebarToggleLabel?: string | undefined;
  onToggleSidebar?: (() => void) | undefined;
  sidebarOpen?: boolean | undefined;
};

export const WorkspaceStickyBar = ({
  summary,
  primaryActionLabel,
  onPrimaryAction,
  primaryActionRef,
  primaryDisabled = false,
  cancelHref,
  statusText,
  errorText,
  sidebarToggleLabel,
  onToggleSidebar,
  sidebarOpen = false,
}: WorkspaceStickyBarProps) => {
  return (
    <section className={styles.stickyBar} aria-label="選択内容と操作">
      <div className={styles.stickyBarInner}>
        <div className={styles.stickySummary}>
          {summary}
          <output className={styles.stickyStatus} aria-live="polite">
            {statusText}
          </output>
          {errorText ? (
            <p className={styles.stickyError} role="alert">
              <WarningCircle aria-hidden="true" />
              <span>{errorText}</span>
            </p>
          ) : null}
        </div>

        <div className={styles.stickyActions}>
          {sidebarToggleLabel ? (
            <div className={styles.mobileOnly}>
              <Button
                type="button"
                variant="outline"
                status="secondary"
                onClick={onToggleSidebar}
                aria-expanded={sidebarOpen}
                size="sm"
              >
                {sidebarOpen
                  ? `${sidebarToggleLabel}を閉じる`
                  : sidebarToggleLabel}
              </Button>
            </div>
          ) : null}

          {cancelHref ? (
            <Button asChild variant="ghost" status="secondary" size="md">
              <Link href={cancelHref}>キャンセル</Link>
            </Button>
          ) : null}

          <Button
            ref={primaryActionRef}
            type="button"
            status="primary"
            onClick={onPrimaryAction}
            disabled={primaryDisabled}
            size="md"
          >
            {primaryActionLabel}
          </Button>
        </div>
      </div>
    </section>
  );
};
