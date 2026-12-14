import { FormProvider, useForm } from 'react-hook-form';

import { BasicInfoSection } from './BasicInfoSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionFormInput } from '../schema';

const meta = {
  title: 'Pages/Sessions/作成/Components/BasicInfoSection',
  component: BasicInfoSection,
  render: function Render(args) {
    const form = useForm<SessionFormInput>({
      defaultValues: { sessionName: '', sessionDescription: '' },
    });

    return (
      <FormProvider {...form}>
        <BasicInfoSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<typeof BasicInfoSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const WithErrors: Story = {
  name: 'エラーあり',
  args: {
    errors: {
      sessionName: {
        type: 'too_small',
        message: 'セッション名を入力してください',
      },
      sessionDescription: {
        type: 'too_small',
        message: '募集文を入力してください',
      },
    },
  },
};
