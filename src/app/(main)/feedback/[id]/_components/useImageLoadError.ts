import { useCallback, useState } from 'react';

/** 画像を読み込めなかったことを覚える。`imageRef` と `handleError` を同じ img に渡して使う。 */
export const useImageLoadError = () => {
  const [hasLoadError, setHasLoadError] = useState(false);
  const handleError = () => setHasLoadError(true);
  // ハイドレーション前に読み込みが失敗すると onError は届かないので、付いた時点でも確かめる
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) setHasLoadError(true);
  }, []);

  return { hasLoadError, imageRef, handleError };
};
