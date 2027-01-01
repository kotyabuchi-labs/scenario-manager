import { SlidersHorizontal } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

/** いま開いているサイトのアドレスバーの絵。左のアイコンを押すことを示す。 */
export const PushGuideAddressBar = () => (
  <span
    role="img"
    aria-label="アドレスバーの左のアイコン"
    className={styles.pushGuide_addressBar}
  >
    <span className={styles.pushGuide_siteIcon}>
      <SlidersHorizontal aria-hidden />
    </span>
    <span className={styles.pushGuide_host}>{window.location.host}</span>
  </span>
);
