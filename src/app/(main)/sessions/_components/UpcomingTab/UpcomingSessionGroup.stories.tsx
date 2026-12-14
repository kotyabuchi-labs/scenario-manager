import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import { UpcomingSessionGroup } from './UpcomingSessionGroup';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/UpcomingSessionGroup',
  component: UpcomingSessionGroup,
  args: {
    group: 'adjusting',
    viewerId: 'group-story',
    sort: 'date_asc',
    listQuery: '?group=adjusting',
    fetcher: async () =>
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
  },
} satisfies Meta<typeof UpcomingSessionGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
