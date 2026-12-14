import { ActivityTimeline } from './ActivityTimeline';
import { HeroSection } from './HeroSection';
import { HomeCalendar } from './HomeCalendar';
import { HomePanels } from './HomePanels';
import { NewScenarios } from './NewScenarios';
import { SystemNotice } from './SystemNotice';
import { TodoSection } from './TodoSection';
import { UpcomingSessions } from './UpcomingSessions';

import type { HomeDashboardData } from '../viewModel';

export const HomeDashboard = ({
  userName,
  today,
  todayLabel,
  nextSession,
  todos,
  upcoming,
  scenarios,
  activities,
  calendarDates,
}: HomeDashboardData) => (
  <HomePanels
    sidebar={
      <>
        <HeroSection
          userName={userName}
          today={today}
          todayLabel={todayLabel}
          nextSession={nextSession}
        />
        <HomeCalendar
          today={today}
          markedDates={
            calendarDates?.map(({ scheduleDate }) => scheduleDate) ?? null
          }
        />
        <SystemNotice />
      </>
    }
    main={
      <>
        <TodoSection todos={todos} />
        <UpcomingSessions upcoming={upcoming} />
        <NewScenarios scenarios={scenarios} />
      </>
    }
    activity={<ActivityTimeline activities={activities} />}
  />
);
