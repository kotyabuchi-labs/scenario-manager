import { FormProvider, useForm } from 'react-hook-form';
import { fn } from 'storybook/test';

import { scenarioFixture } from './fixtures';
import { ScenarioSelectSection } from './ScenarioSelectSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionFormInput } from '../../schema';

const meta = {
  title: 'Pages/Sessions/作成/Components/ScenarioSelectSection',
  component: ScenarioSelectSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  args: {
    systems: [],
    selectedScenario: null,
    onSelect: fn(),
    invitedMembers: [],
  },
  decorators: [
    function WithForm(Story) {
      const form = useForm<SessionFormInput>();

      return (
        <FormProvider {...form}>
          <Story />
        </FormProvider>
      );
    },
  ],
} satisfies Meta<typeof ScenarioSelectSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const Selected: Story = {
  name: '選択中',
  args: {
    selectedScenario: scenarioFixture,
  },
};
