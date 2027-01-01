import { useState } from 'react';

/**
 * 共有中の ID。画面で変えた結果をすぐに出し、
 * 別の画面で変えられていたら、取り直した savedShareId に合わせる
 */
export const useShareId = (savedShareId: string | null) => {
  const [share, setShare] = useState({
    saved: savedShareId,
    current: savedShareId,
  });
  if (share.saved !== savedShareId) {
    setShare({ saved: savedShareId, current: savedShareId });
  }

  const setShareId = (current: string | null) =>
    setShare((previous) => ({ ...previous, current }));

  return { shareId: share.current, setShareId };
};
