import { FormProvider, useForm } from 'react-hook-form';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionRecruitmentPreview } from './SessionRecruitmentPreview';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { SessionFormInput } from '../schema';

type PreviewStoryProps = ComponentProps<typeof SessionRecruitmentPreview> & {
  defaultValues?: Partial<SessionFormInput>;
};

const meta = {
  title: 'Pages/Sessions/作成/Components/SessionRecruitmentPreview',
  component: SessionRecruitmentPreview,
  parameters: { layout: 'centered' },
  args: { creatorName: 'あおい', scenario: null },
  render: function Render({ defaultValues, ...args }) {
    const methods = useForm<SessionFormInput>({
      defaultValues: {
        sessionName: '',
        sessionDescription: '',
        ...defaultValues,
      },
    });
    return (
      <FormProvider {...methods}>
        <SessionRecruitmentPreview {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<PreviewStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Scheduled: Story = {
  name: '日程あり',
  args: { scenario: scenarioFixture, defaultValues: filledSessionValues },
};
