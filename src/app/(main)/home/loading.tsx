import { HomePanels } from './_components/HomePanels';
import { grid as todoGrid } from './_components/TodoSection/styles';
import { TodoCardSkeleton } from './_components/TodoSection/TodoCardSkeleton';
import * as styles from './styles';

import { ScenarioCardSkeleton } from '@/app/(main)/scenarios/_components/ScenarioCardSkeleton';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import * as panelStyles from '@/components/blocks/BrowsePanel/styles';
import * as calendarStyles from '@/components/blocks/MiniCalendar/styles';
import { SessionCardSkeleton } from '@/components/blocks/SessionCard';
import { Card } from '@/components/elements/card/card';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const todoCards = [1, 2];
const sessionCards = [1, 2, 3, 4];
const scenarioCards = [1, 2, 3, 4];
const calendarWeeks = [1, 2, 3, 4, 5, 6];
const calendarDays = [1, 2, 3, 4, 5, 6, 7];
const activityRows = [1, 2, 3, 4];
const activityFilters = [56, 92, 80];

export default function HomeLoading() {
  return (
    <SkeletonStatus label="ホームを読み込み中">
      <HomePanels
        loading
        sidebar={
          <>
            <div className={styles.greeting}>
              <Skeleton width="40%" height={16} withA11y={false} />
              <Skeleton width="70%" height={20} withA11y={false} />
              <Skeleton width="90%" height={16} withA11y={false} />
            </div>
            <div className={styles.countdownCard}>
              <Skeleton width="55%" withA11y={false} />
              <Skeleton width={56} height={40} withA11y={false} />
              <Skeleton width="65%" withA11y={false} />
              <Skeleton width="75%" withA11y={false} />
            </div>
            <section className={calendarStyles.calendar_section}>
              <div className={calendarStyles.calendar_header}>
                <Skeleton width={96} height={18} withA11y={false} />
                <div className={panelStyles.actionSpacer} />
                <Skeleton
                  width="var(--sizes-control-xs)"
                  height="var(--sizes-control-xs)"
                  variant="rectangle"
                  withA11y={false}
                />
                <Skeleton
                  width="var(--sizes-control-xs)"
                  height="var(--sizes-control-xs)"
                  variant="rectangle"
                  withA11y={false}
                />
              </div>
              <Card padding="sm">
                <table className={calendarStyles.calendar_table}>
                  <thead>
                    <tr>
                      {calendarDays.map((day) => (
                        <th
                          key={day}
                          scope="col"
                          className={calendarStyles.calendar_weekday}
                        >
                          <Skeleton
                            width="55%"
                            height={12}
                            className={styles.calendarSkeleton_weekday}
                            withA11y={false}
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {calendarWeeks.map((week) => (
                      <tr key={week}>
                        {calendarDays.map((day) => (
                          <td key={day}>
                            <div className={calendarStyles.calendar_day()}>
                              <Skeleton
                                width="45%"
                                height={12}
                                withA11y={false}
                              />
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </section>
            <section className={styles.sidebarSection}>
              <Skeleton width={64} height={18} withA11y={false} />
              <Card padding="md">
                <div className={styles.notice_content}>
                  <Skeleton width="75%" withA11y={false} />
                  <Skeleton lines={3} withA11y={false} />
                </div>
              </Card>
            </section>
          </>
        }
        main={
          <>
            <section className={styles.mainSection}>
              <header className={panelStyles.headingRow({ layout: 'filter' })}>
                <Skeleton width={112} height={20} withA11y={false} />
                <Skeleton
                  width={36}
                  height={18}
                  variant="rectangle"
                  withA11y={false}
                />
                <Skeleton width={144} height={14} withA11y={false} />
              </header>
              <ul className={todoGrid}>
                {todoCards.map((card) => (
                  <TodoCardSkeleton key={card} />
                ))}
              </ul>
            </section>
            <section className={styles.mainSection}>
              <header className={panelStyles.headingRow({ layout: 'filter' })}>
                <Skeleton width={192} height={20} withA11y={false} />
                <Skeleton
                  width={36}
                  height={18}
                  variant="rectangle"
                  withA11y={false}
                />
                <div className={panelStyles.actionSpacer} />
                <div className={styles.sessions_actions}>
                  <Skeleton
                    width={88}
                    height="var(--sizes-control-sm)"
                    variant="rectangle"
                    withA11y={false}
                  />
                  <Skeleton
                    width={140}
                    height="var(--sizes-control-md)"
                    variant="rectangle"
                    withA11y={false}
                  />
                </div>
              </header>
              <ul className={styles.sessions_grid}>
                {sessionCards.map((card) => (
                  <li key={card} className={styles.sessions_item}>
                    <SessionCardSkeleton />
                  </li>
                ))}
              </ul>
            </section>
            <section className={styles.mainSection}>
              <header className={panelStyles.headingRow({ layout: 'filter' })}>
                <Skeleton width={176} height={20} withA11y={false} />
                <div className={panelStyles.actionSpacer} />
                <Skeleton
                  width={120}
                  height="var(--sizes-control-sm)"
                  variant="rectangle"
                  withA11y={false}
                />
              </header>
              <div className={styles.scenarioGrid}>
                {scenarioCards.map((card) => (
                  <ScenarioCardSkeleton key={card} />
                ))}
              </div>
            </section>
          </>
        }
        activity={
          <BrowsePanel>
            <div className={styles.activity_content}>
              <header className={panelStyles.headingRow({ layout: 'filter' })}>
                <Skeleton width={176} height={20} withA11y={false} />
              </header>
              <div className={styles.activitySkeleton_filters}>
                {activityFilters.map((width) => (
                  <Skeleton
                    key={width}
                    width={width}
                    height="var(--sizes-control-xs)"
                    variant="rectangle"
                    withA11y={false}
                  />
                ))}
              </div>
              <ol className={styles.activity_list}>
                {activityRows.map((row) => (
                  <li key={row} className={styles.activity_item}>
                    <Skeleton
                      width={32}
                      variant="circle"
                      className={styles.activitySkeleton_icon}
                      withA11y={false}
                    />
                    <div className={styles.activitySkeleton_details}>
                      <Skeleton width="40%" height={12} withA11y={false} />
                      <Skeleton width="90%" withA11y={false} />
                      <Skeleton width="30%" height={12} withA11y={false} />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </BrowsePanel>
        }
      />
    </SkeletonStatus>
  );
}
