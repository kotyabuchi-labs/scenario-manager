import { Export, GearSix, PlusSquare } from '@phosphor-icons/react/ssr';

import { PushGuideAddressBar } from './PushGuideAddressBar';
import { PushGuideApp } from './PushGuideApp';
import { PushGuideNext } from './PushGuideNext';
import * as styles from './styles';

import type { PushUnblockPlace } from '@/lib/webPush/pushEnvironment';

type PushGuideProps = {
  /** 案内する場所。`ios-browser` は、ホーム画面に追加する前の iPhone・iPad */
  place: PushUnblockPlace | 'ios-browser';
};

/** 読み上げには、前の「通知」で伝わる */
const switchOn = <span aria-hidden className={styles.pushGuide_switch} />;

/** プッシュ通知を受け取れるようにする手順。ブラウザと端末の画面の言葉と並びに合わせる。 */
export const PushGuide = ({ place }: PushGuideProps) => (
  <>
    {place === 'address-bar' ? (
      <p className={styles.pushGuide_path}>
        <PushGuideAddressBar />
        <PushGuideNext />
        通知
        {switchOn}
      </p>
    ) : null}
    {place === 'safari' ? (
      <p className={styles.pushGuide_path}>
        Safari
        <PushGuideNext />
        設定
        <PushGuideNext />
        Webサイト
        <PushGuideNext />
        通知
      </p>
    ) : null}
    {place === 'android-browser' ? (
      <ol className={styles.pushGuide_steps}>
        <li className={styles.pushGuide_step}>
          <PushGuideAddressBar />
        </li>
        <li className={styles.pushGuide_step}>
          権限
          <PushGuideNext />
          通知
          {switchOn}
        </li>
      </ol>
    ) : null}
    {place === 'android-app' ? (
      <ol className={styles.pushGuide_steps}>
        <li className={styles.pushGuide_step}>
          <GearSix size={20} aria-hidden />
          Androidの設定
          <PushGuideNext />
          アプリ
        </li>
        <li className={styles.pushGuide_step}>
          <PushGuideApp />
        </li>
        <li className={styles.pushGuide_step}>通知{switchOn}</li>
      </ol>
    ) : null}
    {place === 'ios-app' ? (
      <ol className={styles.pushGuide_steps}>
        <li className={styles.pushGuide_step}>
          <GearSix size={20} aria-hidden />
          iPhoneの設定
          <PushGuideNext />
          通知
        </li>
        <li className={styles.pushGuide_step}>
          <PushGuideApp />
        </li>
        <li className={styles.pushGuide_step}>通知を許可{switchOn}</li>
      </ol>
    ) : null}
    {place === 'ios-browser' ? (
      <ol className={styles.pushGuide_steps}>
        <li className={styles.pushGuide_step}>
          <Export size={20} aria-hidden />
          共有
        </li>
        <li className={styles.pushGuide_step}>
          <PlusSquare size={20} aria-hidden />
          ホーム画面に追加
        </li>
        <li className={styles.pushGuide_step}>
          <PushGuideApp />
          を開く
        </li>
      </ol>
    ) : null}
  </>
);
