import { Calendar, CalendarCheck, Clock } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';

import type { Ref } from 'react';

const DM_NOTICES = [
  { Icon: Calendar, title: 'スケジュール未提出', target: null, time: '20:00' },
  {
    Icon: CalendarCheck,
    title: '日程未確定',
    target: 'GM・作成者',
    time: '20:00',
  },
  { Icon: Clock, title: '開催', target: null, time: '前日・1時間前' },
] as const;

type DiscordDmExplanationProps = {
  headingRef: Ref<HTMLHeadingElement>;
};

/** Discord の DM で届くお知らせを説明し、受け取るかを尋ねる。 */
export const DiscordDmExplanation = ({
  headingRef,
}: DiscordDmExplanationProps) => (
  <div className={styles.explanation}>
    <h3 ref={headingRef} tabIndex={-1} className={styles.question}>
      DiscordのDMで通知を受け取りますか？
    </h3>
    <ul aria-label="DMで届くお知らせ" className={styles.noticeList}>
      {DM_NOTICES.map(({ Icon, title, target, time }) => (
        <li key={title} className={styles.notice}>
          <span className={styles.noticeIcon} aria-hidden>
            <Icon size={20} />
          </span>
          <span className={styles.noticeTitle}>{title}</span>
          {isNil(target) ? null : (
            <Badge size="sm" variant="muted">
              {target}
            </Badge>
          )}
          <Badge size="sm" variant="subtle" className={styles.noticeTime}>
            {time}
          </Badge>
        </li>
      ))}
    </ul>
    <p className={styles.note}>
      受け取らなくても、すべての機能を使えます。アプリ設定の「Discord
      DM通知」でいつでも変更できます。
    </p>
  </div>
);
