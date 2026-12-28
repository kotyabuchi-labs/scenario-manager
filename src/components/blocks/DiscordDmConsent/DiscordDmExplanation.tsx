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
      '日程をまだ確定していないセッションがあるとき、GMと作成者に20時にお知らせ',
  },
  {
    Icon: Clock,
    title: 'セッション開始前のお知らせ',
    description: '日程が決まったセッションの前日と1時間前にお知らせ',
  },
] as const;

type DiscordDmExplanationProps = {
  headingRef: Ref<HTMLHeadingElement>;
};

/** Discord の DM で届くお知らせを説明し、受け取るかを尋ねる。 */
export const DiscordDmExplanation = ({
  headingRef,
}: DiscordDmExplanationProps) => (
  <div className={styles.explanation}>
    <div className={styles.intro}>
      <h3 ref={headingRef} tabIndex={-1} className={styles.question}>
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
    <p className={styles.note}>
      <Info size={16} className={styles.noteIcon} aria-hidden />
      <span>
        受け取らなくても、アプリはすべての機能を使えます。あとから
        <strong className={styles.noteStrong}>設定</strong>
        の「通知」でいつでも切り替えられます。Discordのプライバシー設定によっては、DMが届かないことがあります。
      </span>
    </p>
  </div>
);
