import { useEffect, useRef, useState } from 'react';
import { isNil } from 'ramda';

import * as styles from './styles';

/** 画面の中だけで移ったことを、読み上げで題名を伝えて知らせる。最初の画面はブラウザーが読み上げる。 */
export const RouteAnnouncer = () => {
  const [announcement, setAnnouncement] = useState('');
  const shownTitle = useRef<string | null>(null);

  useEffect(() => {
    const announce = () => {
      if (!isNil(shownTitle.current) && shownTitle.current !== document.title)
        setAnnouncement(document.title);
      shownTitle.current = document.title;
    };
    // 題名は、移った先の画面のプログラムを読み終えてから替わる
    const observer = new MutationObserver(announce);
    observer.observe(document.head, { childList: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div role="alert" aria-live="assertive" className={styles.announcer}>
      {announcement}
    </div>
  );
};
