import { useEffect } from 'react';
import { useSetAtom } from 'jotai';

import { setLoginPopupAtom } from '@/store/loginPopup';

/** 認証の別ウィンドウを開いたままにする。Storybook では実際のウィンドウを開かない。 */
export const OpenLoginPopup = () => {
  const setPopup = useSetAtom(setLoginPopupAtom);
  useEffect(() => {
    setPopup({
      window: { closed: false, close: () => {} },
      provider: 'discord',
      isLinking: false,
    });
  }, [setPopup]);
  return null;
};
