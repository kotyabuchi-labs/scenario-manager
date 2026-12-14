import { CalendarBlank } from '@phosphor-icons/react/ssr';

import { CALENDAR_DAYS, CALENDAR_WEEKDAYS } from './content';
import * as styles from './heroStyles';

import { DateBlock } from '@/components/elements/DateBlock';
import { Pill } from '@/components/elements/Pill';

export const HeroIllustration = () => (
  <div aria-hidden="true" className={styles.illustration}>
    <div className={styles.illustration_panel} />

    <div className={styles.illustration_countdown}>
      <span className={styles.illustration_countdownLabel}>
        次のセッションまで
      </span>
      <span className={styles.illustration_countdownDays}>
        あと
        <strong className={styles.illustration_countdownNumber}>7</strong>日
      </span>
      <time dateTime="2026-12-05T13:00:00+09:00">12月5日（土）13:00〜</time>
      <strong className={styles.illustration_cardTitle}>
        廃線ラストトレイン卓
      </strong>
    </div>

    <div className={styles.illustration_scenario}>
      <div className={styles.illustration_scenarioCover}>
        <Pill tone="neutralSubtle" size="xs">
          クトゥルフ神話TRPG
        </Pill>
      </div>
      <div className={styles.illustration_scenarioDetails}>
        <strong className={styles.illustration_cardTitle}>
          深海より還る声
        </strong>
        <div className={styles.illustration_tags}>
          <Pill tone="neutralSubtle" size="xs">
            現代
          </Pill>
          <Pill tone="neutralSubtle" size="xs">
            クローズド
          </Pill>
        </div>
        <span className={styles.illustration_metadata}>2〜3人 ・ 4〜5時間</span>
      </div>
    </div>

    <div className={styles.illustration_schedule}>
      <DateBlock
        date="2026-12-12"
        className={styles.illustration_scheduleDate}
      />
      <div className={styles.illustration_details}>
        <span className={styles.illustration_caption}>エモクロアTRPG</span>
        <strong className={styles.illustration_cardTitle}>
          ひだまり喫茶の七不思議
        </strong>
        <span className={styles.illustration_metadata}>
          14:00〜17:00 ・ 2人
        </span>
      </div>
      <Pill tone="blue" className={styles.illustration_scheduleStatus}>
        準備中
      </Pill>
    </div>

    <div className={styles.illustration_calendar}>
      <strong>2026年12月</strong>
      <div className={styles.illustration_calendarGrid}>
        {CALENDAR_WEEKDAYS.map((weekday) => (
          <span key={weekday} className={styles.illustration_calendarWeekday}>
            {weekday}
          </span>
        ))}
        {CALENDAR_DAYS.map(({ date, day, isOutsideMonth, hasSession }) => (
          <span
            key={date}
            className={styles.illustration_calendarDay({
              isOutsideMonth,
              hasSession,
            })}
          >
            {day}
            <span className={styles.illustration_calendarDot({ hasSession })} />
          </span>
        ))}
      </div>
    </div>

    <div className={styles.illustration_reminder}>
      <span className={styles.illustration_reminderIcon}>
        <CalendarBlank />
      </span>
      <div className={styles.illustration_details}>
        <strong>スケジュールを提出しました</strong>
        <span className={styles.illustration_caption}>
          星喰みの庭 ・ 4人中3人が提出済み
        </span>
      </div>
    </div>
  </div>
);
