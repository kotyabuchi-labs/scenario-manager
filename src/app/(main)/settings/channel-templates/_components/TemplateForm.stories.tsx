import { FormProvider, useForm } from 'react-hook-form';
import { fn } from 'storybook/test';

import { cocTemplate } from '../__mocks__/templates';
import { TemplateForm } from './TemplateForm';

import type { Meta, StoryObj } from '@storybook/react';
import type { ChannelTemplate } from '@/lib/channelTemplates/schema';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/TemplateForm',
  component: TemplateForm,
  args: {
    editing: cocTemplate,
    sessionCount: 0,
    isTitleFocused: false,
    onCreated: fn(),
    onDeleted: fn(),
  },
  render: function Render(args) {
    const { name, channels } = cocTemplate;
    const form = useForm<ChannelTemplate>({
      defaultValues: { name, channels },
    });
    return (
      <FormProvider {...form}>
        <TemplateForm {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<typeof TemplateForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Shared: Story = {
  name: '共有中',
  args: { editing: { ...cocTemplate, shareId: 'K7M2QX9R4TBN' } },
};
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
