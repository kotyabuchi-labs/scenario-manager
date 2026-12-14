import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { useUpcomingFilters } from '../useUpcomingFilters';
import { SessionGroupFilter } from './SessionGroupFilter';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { SessionGroupFilterProps } from './SessionGroupFilter';

const SessionGroupFilterStory = (
  props: Omit<SessionGroupFilterProps, 'group' | 'onGroupChange'>,
) => {
  const { params, setParams } = useUpcomingFilters();
  return (
    <SessionGroupFilter
      {...props}
      group={params.group}
      onGroupChange={(group) => void setParams({ group })}
    />
  );
};

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionGroupFilter',
  component: SessionGroupFilterStory,
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <Story />
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof SessionGroupFilterStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithCounts: Story = {
  name: '件数つき',
  args: {
    counts: { all: 6, scheduled: 3, adjusting: 2, recruiting: 1 },
  },
};
