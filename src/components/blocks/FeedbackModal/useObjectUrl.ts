import { useEffect, useState } from 'react';
import { isNil } from 'ramda';

/** ファイルを画像として表示するための URL。ファイルが変わるか、部品が外れたら解放する。 */
export const useObjectUrl = (file: File | null | undefined): string | null => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isNil(file)) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return objectUrl;
};
