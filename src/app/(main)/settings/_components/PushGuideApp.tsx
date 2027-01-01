import Image from 'next/image';

import * as styles from './styles';

const ICON_SIZE = 24;

/** 端末の画面に並ぶ、ホーム画面に追加したこのアプリ。 */
export const PushGuideApp = () => (
  <span className={styles.pushGuide_app}>
    <Image
      src="/icons/icon-192.png"
      alt=""
      width={ICON_SIZE}
      height={ICON_SIZE}
      unoptimized
      className={styles.pushGuide_appIcon}
    />
    シナプレ管理くん
  </span>
);
