import { FormProvider, useForm } from 'react-hook-form';

import { mockOwnTemplates } from '../../__mocks__/ownTemplates';
import { OtherSection } from './OtherSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { SessionFormInput } from '../schema';

type OtherSectionStoryProps = ComponentProps<typeof OtherSection> & {
  defaultValues?: Partial<SessionFormInput>;
};

const meta = {
  title: 'Pages/Sessions/作成/Components/OtherSection',
  component: OtherSection,
  args: { ownTemplates: mockOwnTemplates },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<SessionFormInput>({
      defaultValues: { scheduleCandidates: [], ...defaultValues },
    });
    return (
      <FormProvider {...form}>
        <OtherSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<OtherSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unscheduled: Story = {
  name: '日程未定',
  args: {
    defaultValues: { scheduleType: 'later', recruitedPlayerCount: 0 },
  },
};

export const Scheduled: Story = {
  name: '日程あり',
  args: {
    defaultValues: {
      scheduleType: 'specify',
      scheduleCandidates: [
        { from: '2026-12-06T20:00', to: '2026-12-07T00:00' },
      ],
      tools: 'Discord + ココフォリア',
      recruitedPlayerCount: 1,
      isBeginnerFriendly: true,
    },
  },
};
