import {
  Calendar,
  CalendarCheck,
  Clock,
  Info,
} from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import type { Ref } from 'react';

const DM_NOTICES = [
  {
    Icon: Calendar,
    title: 'スケジュール提出のリマインド',
    description:
      'スケジュールをまだ出していないセッションがあるとき、20時にお知らせ',
  },
  {
    Icon: CalendarCheck,
    title: '日程確定のリマインド',
    description:
      '日程をまだ確定していないセッションがあるとき、GMに20時にお知らせ',
  },
  {
    Icon: Clock,
    title: 'セッション開始前のお知らせ',
    description: '日程が決まったセッションの前日と1時間前にお知らせ',
  },
] as const;

type SignupNotificationProps = {
  headingRef: Ref<HTMLHeadingElement>;
};

/** Discord の DM で届くお知らせを説明し、受け取るかを尋ねる。 */
export const SignupNotification = ({ headingRef }: SignupNotificationProps) => (
  <>
    <div className={styles.notificationIntro}>
      <h3
        ref={headingRef}
        tabIndex={-1}
        className={styles.notificationQuestion}
      >
        DiscordのDMで通知を受け取りますか？
      </h3>
      <p>
        シナプレ管理くんのBotが、次のお知らせをあなたのDiscordにDMで送ります
      </p>
    </div>
    <ul aria-label="DMで届くお知らせ" className={styles.noticeList}>
      {DM_NOTICES.map(({ Icon, title, description }) => (
        <li key={title} className={styles.notice}>
          <span className={styles.noticeIcon} aria-hidden>
            <Icon size={20} />
          </span>
          <div className={styles.noticeText}>
            <p className={styles.noticeTitle}>{title}</p>
            <p>{description}</p>
          </div>
        </li>
      ))}
    </ul>
    <p className={styles.notificationNote}>
      <Info size={16} className={styles.notificationNoteIcon} aria-hidden />
      <span>
        受け取らなくても、アプリはすべての機能を使えます。あとから
        <strong className={styles.notificationNoteStrong}>設定</strong>
        の「通知」でいつでも切り替えられます。Discordのプライバシー設定によっては、DMが届かないことがあります。
      </span>
    </p>
  </>
);
