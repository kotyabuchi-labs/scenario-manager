'use client';

import { useId, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import * as styles from '../styles';

import { Button } from '@/components/elements/button/button';

type SectionLoadErrorProps = {
  /** 取得できなかったもの。「〜を取得できませんでした」の前に置く。 */
  subject: string;
  align?: 'center' | 'start';
};

/** ホームの取得に失敗したことと、サーバーから取り直す「再試行」を出す。 */
export const SectionLoadError = ({
  subject,
  align = 'center',
}: SectionLoadErrorProps) => {
  const messageId = useId();
  const router = useRouter();
  const [isRetrying, startTransition] = useTransition();

  return (
    <div className={styles.loadError({ align })}>
      {/* 再試行がもう一度失敗したことも読み上げで伝わるよう、待つ間は文を入れ替える */}
      <output>
        <span id={messageId}>
          {isRetrying
            ? '読み込んでいます'
            : `${subject}を取得できませんでした。時間をおいて再度お試しください`}
        </span>
      </output>
      <Button
        type="button"
        variant="outline"
        status="secondary"
        size="sm"
        aria-describedby={messageId}
        loading={isRetrying}
        onClick={() => startTransition(() => router.refresh())}
      >
        再試行
      </Button>
    </div>
  );
};
