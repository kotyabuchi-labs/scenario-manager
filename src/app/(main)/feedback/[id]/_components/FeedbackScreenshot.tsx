'use client';

import { useState } from 'react';
import { WarningCircle } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

type FeedbackScreenshotProps = {
  url: string;
};

/** 詳細に添付画像を表示し、読み込みに失敗したときは代替文を表示する。 */
export const FeedbackScreenshot = ({ url }: FeedbackScreenshotProps) => {
  const [hasLoadError, setHasLoadError] = useState(false);

  if (hasLoadError) {
    return (
      <p className={styles.feedbackScreenshot_error}>
        <WarningCircle aria-hidden="true" />
        スクリーンショットを表示できませんでした
      </p>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener"
      aria-label="スクリーンショットを新しいタブで開く"
      className={styles.feedbackScreenshot_link}
    >
      {/* biome-ignore lint/performance/noImgElement: 認証付きの画像を最適化サーバーから取得できないため */}
      <img
        className={styles.feedbackScreenshot_image}
        src={url}
        alt="添付されたスクリーンショット"
        aria-hidden="true"
        loading="lazy"
        // ハイドレーション前に読み込みが失敗すると onError は届かないので、付いた時点でも確かめる
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0) {
            setHasLoadError(true);
          }
        }}
        onError={() => setHasLoadError(true)}
      />
    </a>
  );
};
