import { useAtomValue } from 'jotai';

import * as styles from './styles';
import { titleAnnouncementAtom } from './titleAnnouncement';

/** 画面の中だけで移ったことを、読み上げで題名を伝えて知らせる。 */
export const RouteAnnouncer = () => (
  <div role="alert" aria-live="assertive" className={styles.announcer}>
    {useAtomValue(titleAnnouncementAtom)}
  </div>
);
