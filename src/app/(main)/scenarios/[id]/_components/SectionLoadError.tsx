'use client';

import { useEffect, useId, useRef, useTransition } from 'react';
import { Warning } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';

import * as styles from './styles';

import { RetryButton } from '@/components/elements/retry-button';

type SectionLoadErrorProps = {
  headingId: string;
  title: string;
};

/** 読み込めなかった節を、0件の表示と区別して示し、サーバーから取り直す「再試行」を出す。 */
export const SectionLoadError = ({
  headingId,
  title,
}: SectionLoadErrorProps) => {
  const messageId = useId();
  const router = useRouter();
  const [isRetrying, startTransition] = useTransition();
  const hasRetriedRef = useRef(false);

  // 取り直せるとボタンごと外れるので、行き先の無くなったフォーカスを、入れ替わった節の見出しへ移す
  useEffect(
    () => () => {
      if (!hasRetriedRef.current || document.activeElement !== document.body)
        return;
      document.getElementById(headingId)?.focus();
    },
    [headingId],
  );

  return (
    <div className={styles.section}>
      <h2 id={headingId} className={styles.section_title}>
        {title}
      </h2>
      <div className={styles.section_loadError}>
        {/* 再試行がもう一度失敗したことも読み上げで伝わるよう、待つ間は文を入れ替える */}
        <output className={styles.section_emptyText}>
          <Warning size={14} aria-hidden="true" />
          <span id={messageId}>
            {isRetrying ? '読み込んでいます' : `${title}を読み込めませんでした`}
          </span>
        </output>
        <RetryButton
          variant="outline"
          status="secondary"
          aria-describedby={messageId}
          loading={isRetrying}
          onClick={() => {
            hasRetriedRef.current = true;
            startTransition(() => router.refresh());
          }}
        />
      </div>
    </div>
  );
};
