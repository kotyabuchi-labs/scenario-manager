'use client';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';
import { reloadPage } from '@/lib/reloadPage';

/**
 * 利用者を確認できなかったときに、ヘッダーのログインのボタンの代わりに出す知らせと再試行。
 * 画面の中身も利用者が分からないまま描かれている（エラー画面のこともある）ので、画面ごと読み直す。
 */
export const ViewerUnavailable = () => (
  <div className={styles.viewerUnavailable_container}>
    <output className={styles.viewerUnavailable_message}>
      {VIEWER_UNAVAILABLE_MESSAGE}
    </output>
    <Button
      type="button"
      size="sm"
      variant="outline"
      status="secondary"
      onClick={reloadPage}
    >
      再試行
    </Button>
  </div>
);
