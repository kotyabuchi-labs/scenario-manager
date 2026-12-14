import { useInfiniteQuery } from '@tanstack/react-query';

import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import { upcomingListQueryOptions } from '../../listQueries';
import { SessionCompactGroup } from './SessionCompactGroup';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionCompactGroupProps } from './SessionCompactGroup';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCompactGroup',
  args: { group: 'adjusting', listQuery: '?group=adjusting' },
  render: function Render(args) {
    const query = useInfiniteQuery(
      upcomingListQueryOptions(
        'compact-group-story',
        'date_asc',
        args.group,
        async () =>
          Response.json({
            sessions: [
              createUpcomingSession({
                sessionPhase: 'PREPARATION',
                hasAvailabilitySubmission: false,
                actionLabel: 'スケジュールを提出',
              }),
            ],
            totalCount: 1,
          }),
      ),
    );
    return <SessionCompactGroup {...args} query={query} />;
  },
} satisfies Meta<Omit<SessionCompactGroupProps, 'query'>>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };

export const WithCount: Story = {
  name: '件数つき',
  args: { showCount: true },
};
