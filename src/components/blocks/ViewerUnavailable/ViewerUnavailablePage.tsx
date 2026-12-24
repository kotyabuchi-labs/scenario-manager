'use client';

import { useRouter } from 'next/navigation';

import * as styles from './styles';

import { RouteError } from '@/components/blocks/RouteError';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';

type ViewerUnavailablePageProps = {
  /** 画面の名前。見出しとして読み上げる */
  title: string;
};

/** ログインの要る画面で利用者を確認できなかったときに、画面の中身の代わりに出す知らせと再試行。 */
export const ViewerUnavailablePage = ({
  title,
}: ViewerUnavailablePageProps) => {
  const router = useRouter();

  return (
    <>
      <h1 className={styles.viewerUnavailablePage_title}>{title}</h1>
      <RouteError
        message={VIEWER_UNAVAILABLE_MESSAGE}
        // 共通のヘッダーのログインの状態も、一緒にサーバーから取り直す
        onRetry={() => router.refresh()}
      />
    </>
  );
};

export type { ViewerUnavailablePageProps };
