'use client';

import { useId, useTransition } from 'react';
import { WarningCircle } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

type DetailLoadErrorProps = {
  /** 取得できなかったもの。「〜を取得できませんでした」の前に置く。 */
  subject: string;
};

/** 詳細の一部だけを取得できなかったことと、サーバーから取り直す「再試行」を出す。 */
export const DetailLoadError = ({ subject }: DetailLoadErrorProps) => {
  const messageId = useId();
  const router = useRouter();
  const [isRetrying, startTransition] = useTransition();

  return (
    <div className={styles.detailLoadError}>
      <WarningCircle
        size={18}
        aria-hidden="true"
        className={styles.detailLoadError_icon}
      />
      {/* 再試行がもう一度失敗したことも読み上げで伝わるよう、待つ間は文を入れ替える */}
      <output id={messageId} className={styles.detailLoadError_message}>
        {isRetrying
          ? '読み込んでいます'
          : `${subject}を取得できませんでした。時間をおいてもう一度お試しください。`}
      </output>
      <Button
        type="button"
        variant="ghost"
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
