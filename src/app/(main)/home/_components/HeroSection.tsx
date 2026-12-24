import { CaretRight } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from '../styles';

import type { HomeDashboardData } from '../viewModel';

type HeroSectionProps = Pick<
  HomeDashboardData,
  'userName' | 'today' | 'todayLabel' | 'nextSession'
>;

const getSubtitle = (nextSession: HeroSectionProps['nextSession']) => {
  if (nextSession === 'unavailable') {
    return '次のセッションの日程を取得できませんでした。';
  }
  return nextSession
    ? '次のセッションの準備はできていますか？'
    : '今日も素晴らしい冒険を始めましょう。';
};

export const HeroSection = ({
  userName,
  today,
  todayLabel,
  nextSession,
}: HeroSectionProps) => (
  <>
    <div className={styles.greeting}>
      <time className={styles.greetingDate} dateTime={today}>
        {todayLabel}
      </time>
      <h2 id="home-greeting" className={styles.greetingTitle}>
        ようこそ、{userName}さん
      </h2>
      <p className={styles.greetingSubtitle}>{getSubtitle(nextSession)}</p>
    </div>

    {nextSession && nextSession !== 'unavailable' ? (
      <section
        className={styles.countdownCard}
        aria-labelledby="home-next-session"
      >
        <h2 id="home-next-session" className={styles.countdownLabel}>
          {nextSession.daysUntil >= 0 ? '次のセッションまで' : '次のセッション'}
        </h2>
        {nextSession.daysUntil > 0 ? (
          <p className={styles.countdownDays}>
            あと
            <strong className={styles.countdownNumber}>
              {nextSession.daysUntil}
            </strong>
            日
          </p>
        ) : nextSession.daysUntil === 0 ? (
          <p className={styles.countdownNumber}>今日</p>
        ) : null}
        <time dateTime={nextSession.dateTime}>{nextSession.dateLabel}</time>
        <Link
          className={styles.countdownLink}
          href={`/sessions/${nextSession.gameSessionId}`}
        >
          <span>{nextSession.sessionName}</span>
          <CaretRight size={14} aria-hidden="true" />
        </Link>
      </section>
    ) : null}
  </>
);
